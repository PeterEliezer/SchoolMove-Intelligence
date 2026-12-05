"""Read and write scoping rules for safety incidents.

Administrators see and triage every incident. Drivers see incidents linked to
their own profile, trips or assigned buses and may report new ones. Guardians
read incidents affecting buses or trips used by their linked children.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, or_, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.fleet_access import bus_query_for, driver_profile_for
from app.api.people_access import guardian_profile_for
from app.api.trip_access import trip_query_for
from app.core.dependencies import get_current_active_user
from app.models.bus import Bus, BusDriverAssignment
from app.models.common import AssignmentStatus, UserRole
from app.models.safety import Incident
from app.models.trip import Trip
from app.models.user import User

INCIDENT_FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="Only an administrator or the assigned driver can report this incident",
)


def require_incident_reader(user: User = Depends(get_current_active_user)) -> User:
    """Every active role can read the incidents visible to it."""
    return user


def incident_query_for(db: Session, user: User) -> Select[tuple[Incident]]:
    query = select(Incident)
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is None:
            return query.where(false())
        own_trip_ids = select(Trip.id).where(Trip.driver_id == profile.id)
        own_bus_ids = bus_query_for(db, user).with_only_columns(Bus.id)
        return query.where(
            or_(
                Incident.driver_id == profile.id,
                Incident.trip_id.in_(own_trip_ids),
                Incident.bus_id.in_(own_bus_ids),
            )
        )
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        linked_trip_ids = trip_query_for(db, user).with_only_columns(Trip.id)
        linked_bus_ids = bus_query_for(db, user).with_only_columns(Bus.id)
        return query.where(
            or_(
                Incident.trip_id.in_(linked_trip_ids),
                Incident.bus_id.in_(linked_bus_ids),
            )
        )
    return query


def get_visible_incident(db: Session, incident_id: int, user: User) -> Incident:
    incident = db.scalar(
        incident_query_for(db, user).where(Incident.id == incident_id)
    )
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident


def require_incident_reporter(
    db: Session, user: User, trip: Trip | None, bus: Bus | None
) -> None:
    if user.role is UserRole.ADMIN:
        return
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is None:
            raise INCIDENT_FORBIDDEN
        if trip is not None and trip.driver_id == profile.id:
            return
        if bus is None and trip is None:
            return
        if bus is not None:
            assigned = db.scalar(
                select(BusDriverAssignment.id).where(
                    BusDriverAssignment.bus_id == bus.id,
                    BusDriverAssignment.driver_id == profile.id,
                    BusDriverAssignment.status == AssignmentStatus.ACTIVE,
                )
            )
            if assigned is not None:
                return
    raise INCIDENT_FORBIDDEN


def require_incident_manager(user: User = Depends(get_current_active_user)) -> User:
    if user.role is not UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an administrator can triage incidents",
        )
    return user
