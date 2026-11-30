"""Bus fleet management with role-scoped reads and administrator-only writes."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.fleet_access import (
    bus_query_for,
    get_visible_bus,
    require_driver_reader,
    require_fleet_reader,
)
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.bus import Bus, BusDriverAssignment
from app.models.common import BusStatus, UserRole
from app.models.driver import Driver
from app.models.user import User
from app.schemas.fleet import (
    BusCreate,
    BusListResponse,
    BusResponse,
    BusUpdate,
    DriverLinkCreate,
    DriverLinkResponse,
)
from app.services.fleet import bus_to_response, driver_link_to_response

router = APIRouter(prefix="/buses", tags=["buses"])

admin_only = require_roles(UserRole.ADMIN)


def _bus_by_registration(db: Session, value: str) -> Bus | None:
    return db.scalar(select(Bus).where(Bus.registration_number == value))


def _validate_device_id(db: Session, value: str | None, current_bus_id: int | None = None) -> None:
    if value is None:
        return
    existing = db.scalar(select(Bus).where(Bus.device_id == value))
    if existing is not None and existing.id != current_bus_id:
        raise HTTPException(status_code=409, detail="Device ID is already assigned to another bus")


@router.get("", response_model=BusListResponse, summary="List buses (scoped by role)")
def list_buses(
    q: str | None = Query(default=None, max_length=100),
    status_filter: BusStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_fleet_reader),
    db: Session = Depends(get_db),
) -> BusListResponse:
    query = bus_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(
                Bus.registration_number.ilike(pattern),
                Bus.name.ilike(pattern),
                Bus.device_id.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.where(Bus.status == status_filter)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    buses = db.scalars(query.order_by(Bus.registration_number).limit(limit).offset(offset)).all()
    return BusListResponse(
        items=[bus_to_response(bus) for bus in buses],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{bus_id}", response_model=BusResponse, summary="Bus details")
def read_bus(
    bus_id: int,
    user: User = Depends(require_fleet_reader),
    db: Session = Depends(get_db),
) -> BusResponse:
    return bus_to_response(get_visible_bus(db, bus_id, user))


@router.post(
    "",
    response_model=BusResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a bus (administrator only)",
)
def create_bus(
    payload: BusCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> BusResponse:
    if _bus_by_registration(db, payload.registration_number) is not None:
        raise HTTPException(status_code=409, detail="Registration number is already registered")
    _validate_device_id(db, payload.device_id)

    bus = Bus(**payload.model_dump())
    db.add(bus)
    db.commit()
    db.refresh(bus)
    return bus_to_response(bus)


@router.patch(
    "/{bus_id}",
    response_model=BusResponse,
    summary="Update a bus (administrator only)",
)
def update_bus(
    bus_id: int,
    payload: BusUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> BusResponse:
    bus = db.get(Bus, bus_id)
    if bus is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    changes = payload.model_dump(exclude_unset=True)
    new_registration = changes.get("registration_number")
    if new_registration and new_registration != bus.registration_number:
        if _bus_by_registration(db, new_registration) is not None:
            raise HTTPException(status_code=409, detail="Registration number is already registered")
    if "device_id" in changes:
        _validate_device_id(db, changes["device_id"], bus_id)
    for field, value in changes.items():
        setattr(bus, field, value)
    db.commit()
    db.refresh(bus)
    return bus_to_response(bus)


@router.delete(
    "/{bus_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a bus (administrator only)",
)
def delete_bus(
    bus_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    bus = db.get(Bus, bus_id)
    if bus is None:
        raise HTTPException(status_code=404, detail="Bus not found")
    try:
        db.delete(bus)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Bus is referenced by trips, boarding events or GPS records and cannot be deleted",
        ) from exc


@router.get(
    "/{bus_id}/drivers",
    response_model=list[DriverLinkResponse],
    summary="Drivers assigned to a bus",
)
def list_bus_drivers(
    bus_id: int,
    user: User = Depends(require_driver_reader),
    db: Session = Depends(get_db),
) -> list[DriverLinkResponse]:
    bus = get_visible_bus(db, bus_id, user)
    assignments = sorted(
        bus.driver_assignments,
        key=lambda item: (item.effective_date, item.id),
        reverse=True,
    )
    return [driver_link_to_response(item) for item in assignments]


@router.post(
    "/{bus_id}/drivers",
    response_model=DriverLinkResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Assign a driver to a bus (administrator only)",
)
def assign_driver(
    bus_id: int,
    payload: DriverLinkCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> DriverLinkResponse:
    bus = db.get(Bus, bus_id)
    if bus is None:
        raise HTTPException(status_code=404, detail="Bus not found")
    driver = db.get(Driver, payload.driver_id)
    if driver is None:
        raise HTTPException(status_code=404, detail="Driver not found")

    existing = db.scalar(
        select(BusDriverAssignment).where(
            BusDriverAssignment.bus_id == bus_id,
            BusDriverAssignment.driver_id == payload.driver_id,
            BusDriverAssignment.effective_date == payload.effective_date,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=409, detail="Driver is already assigned to this bus on that date"
        )

    assignment = BusDriverAssignment(
        bus_id=bus_id,
        driver_id=payload.driver_id,
        effective_date=payload.effective_date,
        status=payload.status,
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return driver_link_to_response(assignment)


@router.delete(
    "/{bus_id}/drivers/{driver_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a driver assignment from a bus (administrator only)",
)
def unassign_driver(
    bus_id: int,
    driver_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    assignments = db.scalars(
        select(BusDriverAssignment).where(
            BusDriverAssignment.bus_id == bus_id,
            BusDriverAssignment.driver_id == driver_id,
        )
    ).all()
    if not assignments:
        raise HTTPException(status_code=404, detail="Driver assignment not found")
    for assignment in assignments:
        db.delete(assignment)
    db.commit()
