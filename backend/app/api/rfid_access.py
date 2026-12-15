"""Read-scoping rules for RFID card records.

Administrators see every card. Guardians see only cards linked to children on
their account. Drivers have no access; writes are restricted to administrators
in the router.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.people_access import guardian_profile_for
from app.core.dependencies import get_current_active_user
from app.models.common import UserRole
from app.models.events import RfidCard
from app.models.guardian import StudentGuardian
from app.models.user import User

FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="This role cannot access RFID cards",
)


def require_rfid_reader(user: User = Depends(get_current_active_user)) -> User:
    """Administrators and guardians may read cards; drivers may not."""
    if user.role is UserRole.DRIVER:
        raise FORBIDDEN
    return user


def rfid_query_for(db: Session, user: User) -> Select[tuple[RfidCard]]:
    """Build the role-scoped card query."""
    query = select(RfidCard)
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return (
            query.join(
                StudentGuardian,
                StudentGuardian.student_id == RfidCard.student_id,
            )
            .where(StudentGuardian.guardian_id == guardian.id)
            .distinct()
        )
    return query


def get_visible_card(db: Session, card_id: int, user: User) -> RfidCard:
    card = db.scalar(rfid_query_for(db, user).where(RfidCard.id == card_id))
    if card is None:
        raise HTTPException(status_code=404, detail="RFID card not found")
    return card
