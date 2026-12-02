"""Read-scoping rules for fingerprint template metadata.

Administrators see every enrolment. Guardians see only enrolments for children
linked to their account. Drivers have no access to biometric metadata; writes
are restricted to administrators in the router.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.people_access import guardian_profile_for
from app.core.dependencies import get_current_active_user
from app.models.common import UserRole
from app.models.events import FingerprintEnrollment
from app.models.guardian import StudentGuardian
from app.models.user import User

FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="This role cannot access fingerprint enrolments",
)


def require_fingerprint_reader(user: User = Depends(get_current_active_user)) -> User:
    """Administrators and guardians may read enrolment metadata; drivers may not."""
    if user.role is UserRole.DRIVER:
        raise FORBIDDEN
    return user


def fingerprint_query_for(
    db: Session, user: User
) -> Select[tuple[FingerprintEnrollment]]:
    """Build the role-scoped enrolment query."""
    query = select(FingerprintEnrollment)
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return (
            query.join(
                StudentGuardian,
                StudentGuardian.student_id == FingerprintEnrollment.student_id,
            )
            .where(StudentGuardian.guardian_id == guardian.id)
            .distinct()
        )
    return query


def get_visible_enrollment(
    db: Session, enrollment_id: int, user: User
) -> FingerprintEnrollment:
    enrollment = db.scalar(
        fingerprint_query_for(db, user).where(FingerprintEnrollment.id == enrollment_id)
    )
    if enrollment is None:
        raise HTTPException(status_code=404, detail="Fingerprint enrolment not found")
    return enrollment
