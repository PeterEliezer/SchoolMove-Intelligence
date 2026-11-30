"""Read-scoping rules for trips.

Administrators see all trips. Drivers see only trips assigned to their profile.
Guardians see trips whose route is used by active assignments for their linked
children. Lifecycle writes are checked separately in the trip router.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.fleet_access import driver_profile_for
from app.api.people_access import guardian_profile_for
from app.core.dependencies import get_current_active_user
from app.database.session import get_db
from app.models.common import AssignmentStatus, UserRole
from app.models.guardian import StudentGuardian
from app.models.route import StudentTransportAssignment
from app.models.trip import Trip
from app.models.user import User


def require_trip_reader(user: User = Depends(get_current_active_user)) -> User:
    """All active roles may read trips; writes are restricted in the router."""
    return user


def trip_query_for(db: Session, user: User) -> Select[tuple[Trip]]:
    """Build the role-scoped trip query."""
    query = select(Trip)
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is None:
            return query.where(false())
        return query.where(Trip.driver_id == profile.id)
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return (
            query.join(
                StudentTransportAssignment,
                StudentTransportAssignment.route_id == Trip.route_id,
            )
            .join(
                StudentGuardian,
                StudentGuardian.student_id == StudentTransportAssignment.student_id,
            )
            .where(
                StudentGuardian.guardian_id == guardian.id,
                StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
            )
            .distinct()
        )
    return query


def get_visible_trip(db: Session, trip_id: int, user: User) -> Trip:
    trip = db.scalar(trip_query_for(db, user).where(Trip.id == trip_id))
    if trip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")
    return trip
