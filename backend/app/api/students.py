"""Student management with role-scoped reads and administrator-only writes."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.people_access import (
    get_visible_student,
    require_people_reader,
    student_query_for,
)
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.common import PersonStatus, UserRole
from app.models.guardian import Guardian, StudentGuardian
from app.models.student import Student
from app.models.user import User
from app.schemas.people import (
    GuardianLinkCreate,
    GuardianLinkResponse,
    StudentCreate,
    StudentListResponse,
    StudentResponse,
    StudentUpdate,
)
from app.services.people import student_to_response

router = APIRouter(prefix="/students", tags=["students"])

admin_only = require_roles(UserRole.ADMIN)


def _linked_guardian(link: StudentGuardian) -> GuardianLinkResponse:
    return GuardianLinkResponse(
        id=link.guardian.id,
        name=link.guardian.name,
        phone=link.guardian.phone,
        relationship_label=link.relationship_label,
        is_primary=link.is_primary,
    )


@router.get("", response_model=StudentListResponse, summary="List students (scoped by role)")
def list_students(
    q: str | None = Query(default=None, max_length=100),
    status_filter: PersonStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_people_reader),
    db: Session = Depends(get_db),
) -> StudentListResponse:
    query = student_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(
                Student.student_code.ilike(pattern),
                Student.first_name.ilike(pattern),
                Student.last_name.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.where(Student.status == status_filter)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    students = db.scalars(
        query.order_by(Student.student_code).limit(limit).offset(offset)
    ).all()
    return StudentListResponse(
        items=[student_to_response(student) for student in students],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{student_id}", response_model=StudentResponse, summary="Student details")
def read_student(
    student_id: int,
    user: User = Depends(require_people_reader),
    db: Session = Depends(get_db),
) -> StudentResponse:
    return student_to_response(get_visible_student(db, student_id, user))


@router.post(
    "",
    response_model=StudentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a student (administrator only)",
)
def create_student(
    payload: StudentCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> StudentResponse:
    existing = db.scalar(
        select(Student).where(Student.student_code == payload.student_code)
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Student code is already registered")

    student = Student(**payload.model_dump())
    db.add(student)
    db.commit()
    db.refresh(student)
    return student_to_response(student)


@router.patch(
    "/{student_id}",
    response_model=StudentResponse,
    summary="Update a student (administrator only)",
)
def update_student(
    student_id: int,
    payload: StudentUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> StudentResponse:
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found")

    changes = payload.model_dump(exclude_unset=True)
    new_code = changes.get("student_code")
    if new_code and new_code != student.student_code:
        if db.scalar(select(Student).where(Student.student_code == new_code)) is not None:
            raise HTTPException(status_code=409, detail="Student code is already registered")
    for field, value in changes.items():
        setattr(student, field, value)
    db.commit()
    db.refresh(student)
    return student_to_response(student)


@router.delete(
    "/{student_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a student (administrator only)",
)
def delete_student(
    student_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found")
    try:
        db.delete(student)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Student is referenced by trips, events or fingerprints and cannot be deleted",
        ) from exc


@router.get(
    "/{student_id}/guardians",
    response_model=list[GuardianLinkResponse],
    summary="Guardians linked to a student",
)
def list_student_guardians(
    student_id: int,
    user: User = Depends(require_people_reader),
    db: Session = Depends(get_db),
) -> list[GuardianLinkResponse]:
    student = get_visible_student(db, student_id, user)
    links = sorted(
        student.guardian_links,
        key=lambda link: (not link.is_primary, link.guardian.name.lower()),
    )
    return [_linked_guardian(link) for link in links]


@router.post(
    "/{student_id}/guardians",
    response_model=GuardianLinkResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Link a guardian to a student (administrator only)",
)
def link_guardian(
    student_id: int,
    payload: GuardianLinkCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> GuardianLinkResponse:
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found")
    guardian = db.get(Guardian, payload.guardian_id)
    if guardian is None:
        raise HTTPException(status_code=404, detail="Guardian not found")

    existing = db.scalar(
        select(StudentGuardian).where(
            StudentGuardian.student_id == student_id,
            StudentGuardian.guardian_id == payload.guardian_id,
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Guardian is already linked to this student")

    if payload.is_primary:
        for link in student.guardian_links:
            link.is_primary = False

    link = StudentGuardian(
        student_id=student_id,
        guardian_id=payload.guardian_id,
        relationship_label=payload.relationship_label,
        is_primary=payload.is_primary,
    )
    db.add(link)
    db.commit()
    db.refresh(student)
    return _linked_guardian(
        next(item for item in student.guardian_links if item.guardian_id == payload.guardian_id)
    )


@router.delete(
    "/{student_id}/guardians/{guardian_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Unlink a guardian from a student (administrator only)",
)
def unlink_guardian(
    student_id: int,
    guardian_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    link = db.get(StudentGuardian, (student_id, guardian_id))
    if link is None:
        raise HTTPException(status_code=404, detail="Guardian link not found")
    db.delete(link)
    db.commit()
