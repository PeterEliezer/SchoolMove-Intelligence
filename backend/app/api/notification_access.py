"""Read and write scoping rules for guardian notifications.

Administrators see every notification. Guardians see only notifications
addressed to their own guardian profile. Drivers have no notification inbox.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.people_access import guardian_profile_for
from app.core.dependencies import get_current_active_user
from app.models.common import UserRole
from app.models.guardian import Guardian
from app.models.safety import Notification
from app.models.user import User

NOTIFICATION_FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="Only an administrator or guardian can access notifications",
)


def require_notification_reader(
    user: User = Depends(get_current_active_user),
) -> User:
    if user.role not in (UserRole.ADMIN, UserRole.GUARDIAN):
        raise NOTIFICATION_FORBIDDEN
    return user


def notification_query_for(
    db: Session, user: User
) -> Select[tuple[Notification]]:
    query = select(Notification)
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return query.where(Notification.guardian_id == guardian.id)
    if user.role is UserRole.ADMIN:
        return query
    return query.where(false())


def get_visible_notification(
    db: Session, notification_id: int, user: User
) -> Notification:
    notification = db.scalar(
        notification_query_for(db, user).where(Notification.id == notification_id)
    )
    if notification is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    return notification


def require_notification_manager(
    db: Session, notification: Notification, user: User
) -> None:
    if user.role is UserRole.ADMIN:
        return
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is not None and guardian.id == notification.guardian_id:
            return
    raise NOTIFICATION_FORBIDDEN


__all__ = [
    "get_visible_notification",
    "notification_query_for",
    "require_notification_manager",
    "require_notification_reader",
]
