"""Read/write scoping for end-of-trip inspections.

Administrators see every inspection. Drivers see and complete inspections only
for trips assigned to their own driver profile.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, or_, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.fleet_access import driver_profile_for
from app.core.dependencies import get_current_active_user
from app.models.common import UserRole
from app.models.safety import BusInspection
from app.models.trip import Trip
from app.models.user import User

INSPECTION_FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="Only an administrator or the assigned driver can access this inspection",
)


def require_inspection_reader(
    user: User = Depends(get_current_active_user),
) -> User:
    if user.role not in (UserRole.ADMIN, UserRole.DRIVER):
        raise INSPECTION_FORBIDDEN
    return user


def inspection_query_for(
    db: Session, user: User
) -> Select[tuple[BusInspection]]:
    query = select(BusInspection)
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is None:
            return query.where(false())
        return query.join(Trip, Trip.id == BusInspection.trip_id).where(
            or_(BusInspection.driver_id == profile.id, Trip.driver_id == profile.id)
        )
    if user.role is UserRole.ADMIN:
        return query
    return query.where(false())


def get_visible_inspection(db: Session, inspection_id: int, user: User) -> BusInspection:
    inspection = db.scalar(
        inspection_query_for(db, user).where(BusInspection.id == inspection_id)
    )
    if inspection is None:
        raise HTTPException(status_code=404, detail="Inspection not found")
    return inspection


def require_inspection_manager(db: Session, trip: Trip, user: User) -> None:
    if user.role is UserRole.ADMIN:
        return
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is not None and profile.id == trip.driver_id:
            return
    raise INSPECTION_FORBIDDEN
