"""Read and write scoping rules for GPS positions.

Administrators see every position. Drivers see positions for buses assigned to
them and trips assigned to their profile. Guardians see positions for buses used
by their linked children through active transport assignments. Writes are open to
administrators and the assigned driver; guardians are read-only.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, or_, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.fleet_access import bus_query_for, driver_profile_for
from app.api.people_access import guardian_profile_for
from app.core.dependencies import get_current_active_user
from app.models.bus import Bus, BusDriverAssignment
from app.models.common import AssignmentStatus, UserRole
from app.models.events import GpsPosition
from app.models.trip import Trip
from app.models.user import User

POSITION_FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="Only an administrator or the assigned driver can record this position",
)


def require_gps_reader(user: User = Depends(get_current_active_user)) -> User:
    """Every active role can read the GPS positions visible to it."""
    return user


def gps_position_query_for(
    db: Session, user: User
) -> Select[tuple[GpsPosition]]:
    """Build the role-scoped GPS position query."""
    query = select(GpsPosition)
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is None:
            return query.where(false())
        visible_bus_ids = bus_query_for(db, user).with_only_columns(Bus.id)
        own_trip_ids = select(Trip.id).where(Trip.driver_id == profile.id)
        return query.where(
            or_(
                GpsPosition.bus_id.in_(visible_bus_ids),
                GpsPosition.trip_id.in_(own_trip_ids),
            )
        )
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        visible_bus_ids = bus_query_for(db, user).with_only_columns(Bus.id)
        return query.where(GpsPosition.bus_id.in_(visible_bus_ids))
    return query


def get_visible_position(
    db: Session, position_id: int, user: User
) -> GpsPosition:
    position = db.scalar(
        gps_position_query_for(db, user).where(GpsPosition.id == position_id)
    )
    if position is None:
        raise HTTPException(status_code=404, detail="GPS position not found")
    return position


def require_position_manager(
    db: Session, user: User, bus_id: int, trip: Trip | None
) -> None:
    """Administrators and the assigned driver may record a position."""
    if user.role is UserRole.ADMIN:
        return
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is not None:
            if trip is not None and trip.driver_id == profile.id:
                return
            assigned = db.scalar(
                select(BusDriverAssignment.id).where(
                    BusDriverAssignment.bus_id == bus_id,
                    BusDriverAssignment.driver_id == profile.id,
                    BusDriverAssignment.status == AssignmentStatus.ACTIVE,
                )
            )
            if assigned is not None:
                return
    raise POSITION_FORBIDDEN
