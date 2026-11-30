"""Read-scoping rules for student transport assignments.

Administrators see every assignment. Guardians see only assignments for children
linked to their account. Drivers have no business-data access to these records;
writes are handled separately by the admin-only router dependencies.
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.api.people_access import guardian_profile_for
from app.core.dependencies import get_current_active_user
from app.database.session import get_db
from app.models.common import UserRole
from app.models.guardian import StudentGuardian
from app.models.route import StudentTransportAssignment
from app.models.user import User

FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="This role cannot access student transport assignments",
)


def require_assignment_reader(user: User = Depends(get_current_active_user)) -> User:
    """Administrators and guardians may read assignments; drivers may not."""
    if user.role is UserRole.DRIVER:
        raise FORBIDDEN
    return user


def assignment_query_for(db: Session, user: User) -> Select[tuple[StudentTransportAssignment]]:
    """Build the role-scoped assignment query."""
    query = select(StudentTransportAssignment)
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return query.join(
            StudentGuardian,
            StudentGuardian.student_id == StudentTransportAssignment.student_id,
        ).where(StudentGuardian.guardian_id == guardian.id).distinct()
    return query


def get_visible_assignment(
    db: Session, assignment_id: int, user: User
) -> StudentTransportAssignment:
    assignment = db.scalar(
        assignment_query_for(db, user).where(StudentTransportAssignment.id == assignment_id)
    )
    if assignment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student transport assignment not found",
        )
    return assignment
