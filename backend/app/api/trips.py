"""Trip scheduling and lifecycle management with role-aware actions."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.fleet_access import driver_profile_for
from app.api.trip_access import get_visible_trip, require_trip_reader, trip_query_for
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.bus import Bus
from app.models.common import NotificationType, TripStatus, TripType, UserRole, utcnow
from app.models.driver import Driver
from app.models.route import Route
from app.models.trip import Trip
from app.models.user import User
from app.schemas.trips import (
    TripCreate,
    TripListResponse,
    TripResponse,
    TripUpdate,
)
from app.services.trips import trip_to_response
from app.services.notifications import notify_trip_status

router = APIRouter(prefix="/trips", tags=["trips"])

admin_only = require_roles(UserRole.ADMIN)


def _validate_references(db: Session, route_id: int, bus_id: int, driver_id: int) -> None:
    if db.get(Route, route_id) is None:
        raise HTTPException(status_code=422, detail="route_id must reference a route")
    if db.get(Bus, bus_id) is None:
        raise HTTPException(status_code=422, detail="bus_id must reference a bus")
    if db.get(Driver, driver_id) is None:
        raise HTTPException(status_code=422, detail="driver_id must reference a driver")


def _require_trip_manager(db: Session, trip: Trip, user: User) -> None:
    if user.role is UserRole.ADMIN:
        return
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is not None and profile.id == trip.driver_id:
            return
    raise HTTPException(
        status_code=403,
        detail="Only an administrator or the assigned driver can manage this trip",
    )


def _managed_trip(db: Session, trip_id: int, user: User) -> Trip:
    trip = get_visible_trip(db, trip_id, user)
    _require_trip_manager(db, trip, user)
    return trip


def _ensure_active_slot_free(db: Session, trip: Trip) -> None:
    conflict = db.scalar(
        select(Trip).where(
            Trip.id != trip.id,
            Trip.status == TripStatus.ACTIVE,
            or_(Trip.bus_id == trip.bus_id, Trip.driver_id == trip.driver_id),
        )
    )
    if conflict is not None:
        raise HTTPException(
            status_code=409,
            detail="This bus or driver already has an active trip",
        )


def _commit_trip(db: Session, trip: Trip) -> TripResponse:
    db.commit()
    db.refresh(trip)
    return trip_to_response(trip)


@router.get("", response_model=TripListResponse, summary="List trips (scoped by role)")
def list_trips(
    q: str | None = Query(default=None, max_length=100),
    status_filter: TripStatus | None = Query(default=None, alias="status"),
    trip_type: TripType | None = Query(default=None),
    driver_id: int | None = Query(default=None, gt=0),
    route_id: int | None = Query(default=None, gt=0),
    bus_id: int | None = Query(default=None, gt=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> TripListResponse:
    query = trip_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = (
            query.join(Route, Route.id == Trip.route_id)
            .join(Bus, Bus.id == Trip.bus_id)
            .join(Driver, Driver.id == Trip.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(
                or_(
                    Route.name.ilike(pattern),
                    Bus.registration_number.ilike(pattern),
                    Driver.driver_code.ilike(pattern),
                    User.username.ilike(pattern),
                )
            )
        )
    if status_filter is not None:
        query = query.where(Trip.status == status_filter)
    if trip_type is not None:
        query = query.where(Trip.trip_type == trip_type)
    if driver_id is not None:
        query = query.where(Trip.driver_id == driver_id)
    if route_id is not None:
        query = query.where(Trip.route_id == route_id)
    if bus_id is not None:
        query = query.where(Trip.bus_id == bus_id)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    trips = db.scalars(
        query.order_by(Trip.scheduled_start.desc(), Trip.id.desc()).limit(limit).offset(offset)
    ).all()
    return TripListResponse(
        items=[trip_to_response(trip) for trip in trips],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{trip_id}", response_model=TripResponse, summary="Trip details")
def read_trip(
    trip_id: int,
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> TripResponse:
    return trip_to_response(get_visible_trip(db, trip_id, user))


@router.post(
    "",
    response_model=TripResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Schedule a trip (administrator only)",
)
def create_trip(
    payload: TripCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> TripResponse:
    data = payload.model_dump()
    _validate_references(db, data["route_id"], data["bus_id"], data["driver_id"])
    trip = Trip(**data, status=TripStatus.SCHEDULED)
    db.add(trip)
    return _commit_trip(db, trip)


@router.patch(
    "/{trip_id}",
    response_model=TripResponse,
    summary="Reschedule or reassign a trip (administrator only)",
)
def update_trip(
    trip_id: int,
    payload: TripUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> TripResponse:
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")

    changes = payload.model_dump(exclude_unset=True)
    if any(value is None for value in changes.values()):
        raise HTTPException(status_code=422, detail="Trip fields cannot be null")
    target = {
        "route_id": trip.route_id,
        "bus_id": trip.bus_id,
        "driver_id": trip.driver_id,
    }
    target.update({key: value for key, value in changes.items() if key in target})
    _validate_references(db, target["route_id"], target["bus_id"], target["driver_id"])
    for field, value in changes.items():
        setattr(trip, field, value)
    if trip.status is TripStatus.ACTIVE:
        db.flush()
        try:
            _ensure_active_slot_free(db, trip)
        except HTTPException:
            db.rollback()
            raise
    return _commit_trip(db, trip)


@router.delete(
    "/{trip_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a trip (administrator only)",
)
def delete_trip(
    trip_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    try:
        db.delete(trip)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Trip is referenced by inspections, incidents or notifications and cannot be deleted",
        ) from exc


@router.post("/{trip_id}/start", response_model=TripResponse, summary="Start a trip")
def start_trip(
    trip_id: int,
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> TripResponse:
    trip = _managed_trip(db, trip_id, user)
    if trip.status not in (TripStatus.SCHEDULED, TripStatus.DELAYED):
        raise HTTPException(
            status_code=409, detail="Only a scheduled or delayed trip can be started"
        )
    _ensure_active_slot_free(db, trip)
    trip.status = TripStatus.ACTIVE
    trip.actual_start = utcnow()
    trip.actual_end = None
    response = _commit_trip(db, trip)
    notify_trip_status(db, trip, NotificationType.TRIP_STARTED, "has started")
    return response


@router.post("/{trip_id}/complete", response_model=TripResponse, summary="Complete a trip")
def complete_trip(
    trip_id: int,
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> TripResponse:
    trip = _managed_trip(db, trip_id, user)
    if trip.status is not TripStatus.ACTIVE:
        raise HTTPException(status_code=409, detail="Only an active trip can be completed")
    trip.status = TripStatus.COMPLETED
    trip.actual_end = utcnow()
    response = _commit_trip(db, trip)
    notify_trip_status(db, trip, NotificationType.TRIP_COMPLETED, "has been completed")
    return response


@router.post("/{trip_id}/cancel", response_model=TripResponse, summary="Cancel a trip")
def cancel_trip(
    trip_id: int,
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> TripResponse:
    trip = _managed_trip(db, trip_id, user)
    if trip.status not in (TripStatus.SCHEDULED, TripStatus.DELAYED):
        raise HTTPException(
            status_code=409, detail="Only a scheduled or delayed trip can be cancelled"
        )
    trip.status = TripStatus.CANCELLED
    trip.actual_end = None
    return _commit_trip(db, trip)


@router.post("/{trip_id}/delay", response_model=TripResponse, summary="Mark a trip delayed")
def delay_trip(
    trip_id: int,
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> TripResponse:
    trip = _managed_trip(db, trip_id, user)
    if trip.status is not TripStatus.SCHEDULED:
        raise HTTPException(status_code=409, detail="Only a scheduled trip can be delayed")
    trip.status = TripStatus.DELAYED
    response = _commit_trip(db, trip)
    notify_trip_status(db, trip, NotificationType.DELAY, "has been delayed")
    return response
