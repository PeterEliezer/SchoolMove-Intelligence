"""Read and write scoping rules for boarding and exiting events.

Administrators see every event. Drivers see events for trips assigned to their
profile and may record/correct those trips. Guardians see events for children
linked to their account but never write. Anonymous callers are rejected before
this module runs.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.fleet_access import driver_profile_for
from app.api.people_access import guardian_profile_for
from app.core.dependencies import get_current_active_user
from app.models.common import UserRole
from app.models.events import BoardingEvent
from app.models.guardian import StudentGuardian
from app.models.trip import Trip
from app.models.user import User

FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="Only an administrator or the assigned driver can record this trip's events",
)


def require_boarding_reader(user: User = Depends(get_current_active_user)) -> User:
    """Every active role may read the boarding events visible to it."""
    return user


def boarding_event_query_for(
    db: Session, user: User
) -> Select[tuple[BoardingEvent]]:
    """Build the role-scoped boarding-event query."""
    query = select(BoardingEvent)
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is None:
            return query.where(false())
        return query.join(Trip, Trip.id == BoardingEvent.trip_id).where(
            Trip.driver_id == profile.id
        )
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return (
            query.join(
                StudentGuardian,
                StudentGuardian.student_id == BoardingEvent.student_id,
            )
            .where(StudentGuardian.guardian_id == guardian.id)
            .distinct()
        )
    return query


def get_visible_boarding_event(
    db: Session, event_id: int, user: User
) -> BoardingEvent:
    event = db.scalar(
        boarding_event_query_for(db, user).where(BoardingEvent.id == event_id)
    )
    if event is None:
        raise HTTPException(status_code=404, detail="Boarding event not found")
    return event


def require_trip_manager(db: Session, trip: Trip, user: User) -> None:
    """Administrators and the trip's assigned driver may record events."""
    if user.role is UserRole.ADMIN:
        return
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is not None and profile.id == trip.driver_id:
            return
    raise FORBIDDEN


def require_event_manager(db: Session, event: BoardingEvent, user: User) -> None:
    require_trip_manager(db, event.trip, user)
