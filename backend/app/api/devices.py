"""Authenticated hardware device API.

Devices provision once, then send heartbeats, GPS positions and fingerprint
matches. Ingestion reuses the same services as the web API: GPS positions are
stored in `gps_positions` with `source=device`, and fingerprint matches call
`record_boarding_event`, so hardware cannot bypass assignment or trip rules.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import (
    get_current_device,
    require_device_provisioner,
    require_roles,
)
from app.database.session import get_db
from app.models.bus import Bus
from app.models.common import (
    EnrollmentStatus,
    EventType,
    GpsSource,
    UserRole,
    VerificationMethod,
    utcnow,
)
from app.models.device import Device
from app.models.events import FingerprintEnrollment, GpsPosition
from app.models.trip import Trip
from app.models.user import User
from app.schemas.devices import (
    ActiveTripBrief,
    DeviceFingerprintEventRequest,
    DeviceFingerprintEventResponse,
    DeviceGpsRequest,
    DeviceListResponse,
    DeviceRegisterRequest,
    DeviceRegisterResponse,
    DeviceResponse,
    DeviceStatusResponse,
    DeviceTokenResponse,
    DeviceUpdateRequest,
    HeartbeatRequest,
    HeartbeatResponse,
)
from app.schemas.gps import GpsPositionResponse
from app.services.boarding import event_to_response, record_boarding_event, resolve_auto_event_type
from app.services.devices import (
    active_trip_for_bus,
    device_is_online,
    generate_device_token,
    hash_device_token,
)
from app.services.gps import normalise_recorded_at, position_to_response

router = APIRouter(prefix="/devices", tags=["devices"])

admin_only = require_roles(UserRole.ADMIN)


def _get_device_or_404(db: Session, device_id: str) -> Device:
    device = db.scalar(select(Device).where(Device.device_id == device_id))
    if device is None:
        raise HTTPException(status_code=404, detail="Device not found")
    return device


def _ensure_bus_available(
    db: Session, bus_id: int | None, *, exclude_id: int | None = None
) -> Bus | None:
    if bus_id is None:
        return None
    bus = db.get(Bus, bus_id)
    if bus is None:
        raise HTTPException(status_code=422, detail="bus_id must reference a bus")
    query = select(Device).where(Device.bus_id == bus_id)
    if exclude_id is not None:
        query = query.where(Device.id != exclude_id)
    if db.scalar(query) is not None:
        raise HTTPException(
            status_code=409,
            detail="That bus already has a registered device",
        )
    return bus


def _trip_brief(trip: Trip | None) -> ActiveTripBrief | None:
    if trip is None:
        return None
    return ActiveTripBrief(
        id=trip.id,
        route_name=trip.route.name if trip.route is not None else "",
        bus_id=trip.bus_id,
        status=trip.status,
    )


def _heartbeat_values(db: Session, device: Device) -> dict:
    settings = get_settings()
    active_trip = active_trip_for_bus(db, device.bus_id)
    return {
        "device_id": device.device_id,
        "server_time": utcnow(),
        "bus_id": device.bus_id,
        "bus_registration_number": (
            device.bus.registration_number if device.bus is not None else None
        ),
        "active_trip": _trip_brief(active_trip),
        "heartbeat_interval_seconds": settings.device_heartbeat_interval_seconds,
    }


def _device_response(device: Device) -> DeviceResponse:
    settings = get_settings()
    return DeviceResponse(
        id=device.id,
        device_id=device.device_id,
        name=device.name,
        bus_id=device.bus_id,
        bus_registration_number=(
            device.bus.registration_number if device.bus is not None else None
        ),
        is_active=device.is_active,
        online=device_is_online(
            device, timeout_seconds=settings.device_heartbeat_timeout_seconds
        ),
        firmware_version=device.firmware_version,
        last_seen_at=device.last_seen_at,
        created_at=device.created_at,
    )


@router.post(
    "/register",
    response_model=DeviceRegisterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Provision a device and return its token once",
)
def register_device(
    payload: DeviceRegisterRequest,
    _provisioner: None = Depends(require_device_provisioner),
    db: Session = Depends(get_db),
) -> DeviceRegisterResponse:
    if db.scalar(select(Device).where(Device.device_id == payload.device_id)) is not None:
        raise HTTPException(status_code=409, detail="That device id is already registered")
    _ensure_bus_available(db, payload.bus_id)

    token = generate_device_token()
    device = Device(
        device_id=payload.device_id,
        name=payload.name,
        bus_id=payload.bus_id,
        token_hash=hash_device_token(token),
        firmware_version=payload.firmware_version,
    )
    db.add(device)
    db.commit()
    db.refresh(device)
    return DeviceRegisterResponse(
        id=device.id,
        device_id=device.device_id,
        name=device.name,
        bus_id=device.bus_id,
        token=token,
        created_at=device.created_at,
    )


@router.get(
    "",
    response_model=DeviceListResponse,
    summary="List registered devices (administrator only)",
)
def list_devices(
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> DeviceListResponse:
    devices = db.scalars(select(Device).order_by(Device.id)).all()
    return DeviceListResponse(
        items=[_device_response(device) for device in devices],
        total=len(devices),
    )


@router.patch(
    "/{device_id}",
    response_model=DeviceResponse,
    summary="Update a device assignment or deactivate it (administrator only)",
)
def update_device(
    device_id: str,
    payload: DeviceUpdateRequest,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> DeviceResponse:
    device = _get_device_or_404(db, device_id)
    changes = payload.model_dump(exclude_unset=True)

    if "bus_id" in changes:
        _ensure_bus_available(db, changes["bus_id"], exclude_id=device.id)
    for field, value in changes.items():
        setattr(device, field, value)
    db.commit()
    db.refresh(device)
    return _device_response(device)


@router.post(
    "/{device_id}/token",
    response_model=DeviceTokenResponse,
    summary="Rotate a device token; the old token stops working immediately",
)
def rotate_device_token(
    device_id: str,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> DeviceTokenResponse:
    device = _get_device_or_404(db, device_id)
    token = generate_device_token()
    device.token_hash = hash_device_token(token)
    db.commit()
    return DeviceTokenResponse(device_id=device.device_id, token=token)


@router.post(
    "/heartbeat",
    response_model=HeartbeatResponse,
    summary="Device liveness ping; returns the active trip",
)
def heartbeat(
    payload: HeartbeatRequest,
    device: Device = Depends(get_current_device),
    db: Session = Depends(get_db),
) -> HeartbeatResponse:
    device.last_seen_at = utcnow()
    if payload.firmware_version is not None:
        device.firmware_version = payload.firmware_version
    db.commit()
    db.refresh(device)
    return HeartbeatResponse(**_heartbeat_values(db, device))


@router.get(
    "/status",
    response_model=DeviceStatusResponse,
    summary="Device self-check: assignment, active trip and last heartbeat",
)
def device_status(
    device: Device = Depends(get_current_device),
    db: Session = Depends(get_db),
) -> DeviceStatusResponse:
    values = _heartbeat_values(db, device)
    return DeviceStatusResponse(
        **values,
        name=device.name,
        is_active=device.is_active,
        firmware_version=device.firmware_version,
        last_seen_at=device.last_seen_at,
    )


@router.post(
    "/gps",
    response_model=GpsPositionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record a device-reported GPS position",
)
def record_device_gps(
    payload: DeviceGpsRequest,
    device: Device = Depends(get_current_device),
    db: Session = Depends(get_db),
) -> GpsPositionResponse:
    if device.bus_id is None:
        raise HTTPException(
            status_code=409,
            detail="This device is not assigned to a bus yet",
        )

    trip: Trip | None = None
    if payload.trip_id is not None:
        trip = db.get(Trip, payload.trip_id)
        if trip is None:
            raise HTTPException(status_code=422, detail="trip_id must reference a trip")
        if trip.bus_id != device.bus_id:
            raise HTTPException(
                status_code=422, detail="trip_id must belong to this device's bus"
            )
    else:
        trip = active_trip_for_bus(db, device.bus_id)

    position = GpsPosition(
        bus_id=device.bus_id,
        trip_id=trip.id if trip is not None else None,
        latitude=payload.latitude,
        longitude=payload.longitude,
        accuracy=payload.accuracy,
        recorded_at=normalise_recorded_at(payload.recorded_at),
        source=GpsSource.DEVICE,
    )
    device.last_seen_at = utcnow()
    db.add(position)
    db.commit()
    db.refresh(position)
    return position_to_response(position)


@router.post(
    "/fingerprint-event",
    response_model=DeviceFingerprintEventResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Resolve a sensor match and record boarding/exiting through shared logic",
)
def record_fingerprint_event(
    payload: DeviceFingerprintEventRequest,
    device: Device = Depends(get_current_device),
    db: Session = Depends(get_db),
) -> DeviceFingerprintEventResponse:
    if device.bus_id is None:
        raise HTTPException(
            status_code=409,
            detail="This device is not assigned to a bus yet",
        )

    enrollment = db.scalar(
        select(FingerprintEnrollment).where(
            FingerprintEnrollment.sensor_template_id == payload.sensor_template_id,
            FingerprintEnrollment.status == EnrollmentStatus.ENROLLED,
            or_(
                FingerprintEnrollment.sensor_device_id.is_(None),
                FingerprintEnrollment.sensor_device_id == device.device_id,
            ),
        )
    )
    if enrollment is None:
        raise HTTPException(
            status_code=404,
            detail="No active fingerprint enrolment matches this template on this device",
        )

    if payload.trip_id is not None:
        trip = db.get(Trip, payload.trip_id)
        if trip is None:
            raise HTTPException(status_code=422, detail="trip_id must reference a trip")
        if trip.bus_id != device.bus_id:
            raise HTTPException(
                status_code=422, detail="trip_id must belong to this device's bus"
            )
    else:
        trip = active_trip_for_bus(db, device.bus_id)
    if trip is None:
        raise HTTPException(
            status_code=409,
            detail="No active trip is running for this device's bus",
        )

    event_type = (
        resolve_auto_event_type(db, enrollment.student_id, trip.id)
        if payload.event_type == "auto"
        else EventType(payload.event_type)
    )

    device.last_seen_at = utcnow()
    event = record_boarding_event(
        db,
        trip,
        student_id=enrollment.student_id,
        event_type=event_type,
        verification_method=VerificationMethod.FINGERPRINT,
        device_id=enrollment.sensor_device_id,
        latitude=payload.latitude,
        longitude=payload.longitude,
    )
    # Keep the reporting device visible even for enrolments created without a
    # device id (the shared service resolves the enrolment's value first).
    if event.device_id is None:
        event.device_id = device.device_id
        db.commit()
        db.refresh(event)

    return DeviceFingerprintEventResponse(
        event_type=event.event_type,
        student_id=event.student_id,
        trip_id=event.trip_id,
        event=event_to_response(event),
    )
