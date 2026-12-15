"""Authenticated hardware device API.

Devices provision once, then send heartbeats, GPS positions, RFID scans and
trip start/complete requests. Ingestion reuses the same services as the web API:
GPS positions are stored in `gps_positions` with `source=device`, and RFID
scans call `record_boarding_event`, so hardware cannot bypass assignment or
trip rules.
"""

from fastapi import APIRouter, Depends, HTTPException, Response, status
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
    AssignmentStatus,
    EnrollmentStatus,
    EventType,
    GpsSource,
    NotificationType,
    PersonStatus,
    TripStatus,
    UserRole,
    VerificationMethod,
    utcnow,
)
from app.models.device import Device
from app.models.events import BoardingEvent, GpsPosition, RfidCard
from app.models.route import StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip
from app.models.user import User
from app.schemas.devices import (
    ActiveTripBrief,
    DeviceGpsRequest,
    DeviceListResponse,
    DeviceRegisterRequest,
    DeviceRegisterResponse,
    DeviceResponse,
    DeviceRfidEventRequest,
    DeviceRfidEventResponse,
    DeviceRosterCard,
    DeviceRosterResponse,
    DeviceStatusResponse,
    DeviceTokenResponse,
    DeviceTripCompleteRequest,
    DeviceTripCompleteResponse,
    DeviceTripStartRequest,
    DeviceTripStartResponse,
    DeviceUpdateRequest,
    HeartbeatRequest,
    HeartbeatResponse,
)
from app.schemas.gps import GpsPositionResponse
from app.services.boarding import (
    event_to_response,
    onboard_count,
    record_boarding_event,
    resolve_auto_event_type,
)
from app.services.notifications import notify_trip_status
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


@router.get(
    "/roster",
    response_model=DeviceRosterResponse,
    summary="Download the active RFID roster for offline card checks",
)
def device_roster(
    device: Device = Depends(get_current_device),
    db: Session = Depends(get_db),
) -> DeviceRosterResponse:
    """The ESP32 caches this list so unknown cards are rejected offline.

    Only cards for students with an active assignment on this device's bus (or a
    bus-neutral assignment) are returned, so a unit cannot use another bus's
    roster and the local count cannot drift on a card it is not allowed to
    record. Only the minimum identity needed for a local card check and
    notification is returned.
    """
    assignment_exists = (
        select(StudentTransportAssignment.id)
        .where(
            StudentTransportAssignment.student_id == Student.id,
            StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
            or_(
                StudentTransportAssignment.bus_id == device.bus_id,
                StudentTransportAssignment.bus_id.is_(None),
            ),
        )
        .exists()
    )
    rows = db.execute(
        select(RfidCard, Student)
        .join(Student, Student.id == RfidCard.student_id)
        .where(
            RfidCard.status == EnrollmentStatus.ENROLLED,
            Student.status == PersonStatus.ACTIVE,
            assignment_exists,
        )
        .order_by(Student.last_name, Student.first_name, Student.id)
    ).all()

    cards: list[DeviceRosterCard] = []
    for card, student in rows:
        guardian_phone = None
        guardian_email = None
        if student.guardian_links:
            primary = next(
                (link for link in student.guardian_links if link.is_primary),
                student.guardian_links[0],
            )
            if primary.guardian is not None:
                guardian_phone = primary.guardian.phone
                guardian_email = primary.guardian.email
        cards.append(
            DeviceRosterCard(
                uid=card.uid,
                student_id=student.id,
                student_code=student.student_code,
                first_name=student.first_name,
                last_name=student.last_name,
                class_name=student.class_name,
                guardian_phone=guardian_phone,
                guardian_email=guardian_email,
            )
        )
    return DeviceRosterResponse(generated_at=utcnow(), cards=cards, total=len(cards))


@router.post(
    "/trips/start",
    response_model=DeviceTripStartResponse,
    summary="Start the bus's next scheduled trip from the vehicle button",
)
def start_device_trip(
    payload: DeviceTripStartRequest,
    device: Device = Depends(get_current_device),
    db: Session = Depends(get_db),
) -> DeviceTripStartResponse:
    if device.bus_id is None:
        raise HTTPException(status_code=409, detail="This device is not assigned to a bus yet")

    active = active_trip_for_bus(db, device.bus_id)
    if active is not None:
        return DeviceTripStartResponse(
            trip=_trip_brief(active), started=False, idempotent=True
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
        trip = db.scalar(
            select(Trip)
            .where(
                Trip.bus_id == device.bus_id,
                Trip.status.in_([TripStatus.SCHEDULED, TripStatus.DELAYED]),
            )
            .order_by(Trip.scheduled_start, Trip.id)
        )
    if trip is None:
        raise HTTPException(
            status_code=409,
            detail="No scheduled trip is available for this bus; schedule one in the admin app",
        )
    if trip.status not in (TripStatus.SCHEDULED, TripStatus.DELAYED):
        raise HTTPException(
            status_code=409, detail="Only a scheduled or delayed trip can be started"
        )

    conflict = db.scalar(
        select(Trip).where(
            Trip.id != trip.id,
            Trip.status == TripStatus.ACTIVE,
            (Trip.bus_id == trip.bus_id) | (Trip.driver_id == trip.driver_id),
        )
    )
    if conflict is not None:
        raise HTTPException(
            status_code=409, detail="This bus or driver already has an active trip"
        )

    trip.status = TripStatus.ACTIVE
    trip.actual_start = payload.recorded_at or utcnow()
    trip.actual_end = None
    device.last_seen_at = utcnow()
    db.commit()
    db.refresh(trip)
    notify_trip_status(db, trip, NotificationType.TRIP_STARTED, "has started")
    return DeviceTripStartResponse(trip=_trip_brief(trip), started=True, idempotent=False)


@router.post(
    "/trips/{trip_id}/complete",
    response_model=DeviceTripCompleteResponse,
    summary="Complete a trip once the local onboard count reaches zero",
)
def complete_device_trip(
    trip_id: int,
    payload: DeviceTripCompleteRequest,
    device: Device = Depends(get_current_device),
    db: Session = Depends(get_db),
) -> DeviceTripCompleteResponse:
    if device.bus_id is None:
        raise HTTPException(status_code=409, detail="This device is not assigned to a bus yet")
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.bus_id != device.bus_id:
        raise HTTPException(
            status_code=422, detail="trip_id must belong to this device's bus"
        )
    if trip.status is TripStatus.COMPLETED:
        return DeviceTripCompleteResponse(
            trip=_trip_brief(trip),
            completed=True,
            remaining_onboard=onboard_count(db, trip.id),
        )
    if trip.status is not TripStatus.ACTIVE:
        raise HTTPException(status_code=409, detail="Only an active trip can be completed")

    # The ESP32 already enforces this locally; the backend repeats the check so a
    # faulty or modified device cannot complete a trip with children on board.
    remaining = onboard_count(db, trip.id)
    if remaining > 0 or payload.remaining_onboard > 0:
        raise HTTPException(
            status_code=409,
            detail={
                "message": "Students are still onboard; trip completion rejected",
                "remaining_onboard": max(remaining, payload.remaining_onboard),
            },
        )

    trip.status = TripStatus.COMPLETED
    trip.actual_end = payload.recorded_at or utcnow()
    device.last_seen_at = utcnow()
    db.commit()
    db.refresh(trip)
    notify_trip_status(db, trip, NotificationType.TRIP_COMPLETED, "has been completed")
    return DeviceTripCompleteResponse(
        trip=_trip_brief(trip), completed=True, remaining_onboard=0
    )


@router.post(
    "/rfid-event",
    response_model=DeviceRfidEventResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Resolve an RFID scan and record boarding/exiting through shared logic",
)
def record_rfid_event(
    payload: DeviceRfidEventRequest,
    response: Response,
    device: Device = Depends(get_current_device),
    db: Session = Depends(get_db),
) -> DeviceRfidEventResponse:
    return _record_device_rfid_event(payload, device, db, response)


def _student_contact(student: Student) -> tuple[str, str | None, str | None]:
    """Return the display name and primary guardian contact for Node-RED."""
    name = f"{student.first_name} {student.last_name}".strip()
    if not student.guardian_links:
        return name, None, None
    primary = next(
        (link for link in student.guardian_links if link.is_primary),
        student.guardian_links[0],
    )
    guardian = primary.guardian
    if guardian is None:
        return name, None, None
    return name, guardian.email, guardian.phone


def _record_device_rfid_event(
    payload: DeviceRfidEventRequest,
    device: Device,
    db: Session,
    response: Response | None = None,
) -> DeviceRfidEventResponse:
    if device.bus_id is None:
        raise HTTPException(
            status_code=409,
            detail="This device is not assigned to a bus yet",
        )

    # A retried POST after a lost response must return the original event.
    if payload.event_id is not None:
        existing = db.scalar(
            select(BoardingEvent).where(BoardingEvent.client_event_id == payload.event_id)
        )
        if existing is not None:
            # A retry is not a new resource: report 200 so clients can tell the
            # two cases apart without parsing the body.
            if response is not None:
                response.status_code = status.HTTP_200_OK
            student = db.get(Student, existing.student_id)
            name, email, phone = (
                _student_contact(student) if student is not None else ("", None, None)
            )
            return DeviceRfidEventResponse(
                event_type=existing.event_type,
                student_id=existing.student_id,
                trip_id=existing.trip_id,
                onboard_count=onboard_count(db, existing.trip_id),
                idempotent=True,
                student_name=name,
                guardian_email=email,
                guardian_phone=phone,
                event=event_to_response(existing),
            )

    card = db.scalar(
        select(RfidCard).where(
            RfidCard.uid == payload.rfid_uid,
            RfidCard.status == EnrollmentStatus.ENROLLED,
        )
    )
    if card is None:
        raise HTTPException(
            status_code=404,
            detail="This RFID card is not registered to an active student",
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
        resolve_auto_event_type(db, card.student_id, trip.id)
        if payload.event_type == "auto"
        else EventType(payload.event_type)
    )

    device.last_seen_at = utcnow()
    event = record_boarding_event(
        db,
        trip,
        student_id=card.student_id,
        event_type=event_type,
        verification_method=VerificationMethod.RFID,
        device_id=device.device_id,
        latitude=payload.latitude if payload.gps_valid else None,
        longitude=payload.longitude if payload.gps_valid else None,
        event_timestamp=payload.recorded_at,
        client_event_id=payload.event_id,
        allow_completed_trip=True,
    )

    name, email, phone = _student_contact(card.student)
    return DeviceRfidEventResponse(
        event_type=event.event_type,
        student_id=event.student_id,
        trip_id=event.trip_id,
        onboard_count=onboard_count(db, event.trip_id),
        idempotent=False,
        student_name=name,
        guardian_email=email,
        guardian_phone=phone,
        event=event_to_response(event),
    )
