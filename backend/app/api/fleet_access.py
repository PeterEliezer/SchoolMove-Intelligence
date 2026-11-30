"""Read-scoping rules for fleet, driver and route data.

Administrators see everything and are the only role allowed to write. Drivers see
the buses assigned to them and all active routes as operational reference.
Guardians see only the buses and routes linked to their own children; they
cannot read driver records.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.people_access import guardian_profile_for
from app.core.dependencies import get_current_active_user
from app.database.session import get_db
from app.models.bus import Bus, BusDriverAssignment
from app.models.common import AssignmentStatus, RouteStatus, UserRole
from app.models.driver import Driver
from app.models.guardian import StudentGuardian
from app.models.route import Route, StudentTransportAssignment
from app.models.user import User

DRIVER_FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="This role cannot access driver records",
)


def require_fleet_reader(user: User = Depends(get_current_active_user)) -> User:
    """All active roles may read bus and route data; writes remain admin-only."""
    return user


def require_driver_reader(user: User = Depends(get_current_active_user)) -> User:
    """Only administrators and drivers may read driver records."""
    if user.role is UserRole.GUARDIAN:
        raise DRIVER_FORBIDDEN
    return user


def driver_profile_for(db: Session, user: User) -> Driver | None:
    if user.role is not UserRole.DRIVER:
        return None
    return db.scalar(select(Driver).where(Driver.user_id == user.id))


def bus_query_for(db: Session, user: User) -> Select[tuple[Bus]]:
    """Build the role-scoped bus query."""
    query = select(Bus)
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is None:
            return query.where(false())
        return query.join(
            BusDriverAssignment, BusDriverAssignment.bus_id == Bus.id
        ).where(
            BusDriverAssignment.driver_id == profile.id,
            BusDriverAssignment.status == AssignmentStatus.ACTIVE,
        ).distinct()
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return query.join(
            StudentTransportAssignment, StudentTransportAssignment.bus_id == Bus.id
        ).join(
            StudentGuardian, StudentGuardian.student_id == StudentTransportAssignment.student_id
        ).where(
            StudentGuardian.guardian_id == guardian.id,
            StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
        ).distinct()
    return query


def get_visible_bus(db: Session, bus_id: int, user: User) -> Bus:
    bus = db.scalar(bus_query_for(db, user).where(Bus.id == bus_id))
    if bus is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bus not found")
    return bus


def driver_query_for(db: Session, user: User) -> Select[tuple[Driver]]:
    """Build the role-scoped driver query."""
    query = select(Driver)
    if user.role is UserRole.DRIVER:
        profile = driver_profile_for(db, user)
        if profile is None:
            return query.where(false())
        return query.where(Driver.id == profile.id)
    if user.role is UserRole.GUARDIAN:
        return query.where(false())
    return query


def get_visible_driver(db: Session, driver_id: int, user: User) -> Driver:
    driver = db.scalar(driver_query_for(db, user).where(Driver.id == driver_id))
    if driver is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found")
    return driver


def route_query_for(db: Session, user: User) -> Select[tuple[Route]]:
    """Build the role-scoped route query."""
    query = select(Route)
    if user.role is UserRole.DRIVER:
        return query.where(Route.status == RouteStatus.ACTIVE)
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return query.join(
            StudentTransportAssignment, StudentTransportAssignment.route_id == Route.id
        ).join(
            StudentGuardian, StudentGuardian.student_id == StudentTransportAssignment.student_id
        ).where(
            StudentGuardian.guardian_id == guardian.id,
            StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
        ).distinct()
    return query


def get_visible_route(db: Session, route_id: int, user: User) -> Route:
    route = db.scalar(route_query_for(db, user).where(Route.id == route_id))
    if route is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Route not found")
    return route
