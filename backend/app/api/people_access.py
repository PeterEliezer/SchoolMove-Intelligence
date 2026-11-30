"""Shared read-scoping rules for student and guardian data."""

from fastapi import Depends, HTTPException, status
from sqlalchemy import false, select
from sqlalchemy.orm import Session
from sqlalchemy.sql import Select

from app.core.dependencies import get_current_active_user
from app.database.session import get_db
from app.models.common import UserRole
from app.models.guardian import Guardian, StudentGuardian
from app.models.student import Student
from app.models.user import User

FORBIDDEN = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="This role cannot access student or guardian records",
)


def require_people_reader(user: User = Depends(get_current_active_user)) -> User:
    """Administrators and guardians may read; drivers have no business data access yet."""
    if user.role is UserRole.DRIVER:
        raise FORBIDDEN
    return user


def guardian_profile_for(db: Session, user: User) -> Guardian | None:
    if user.role is not UserRole.GUARDIAN:
        return None
    return db.scalar(select(Guardian).where(Guardian.user_id == user.id))


def student_query_for(db: Session, user: User) -> Select[tuple[Student]]:
    """Administrators see every student; guardians see only their linked children."""
    query = select(Student)
    if user.role is UserRole.GUARDIAN:
        guardian = guardian_profile_for(db, user)
        if guardian is None:
            return query.where(false())
        return query.join(
            StudentGuardian, StudentGuardian.student_id == Student.id
        ).where(StudentGuardian.guardian_id == guardian.id)
    return query


def get_visible_student(db: Session, student_id: int, user: User) -> Student:
    student = db.scalar(
        student_query_for(db, user).where(Student.id == student_id)
    )
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Student not found"
        )
    return student
