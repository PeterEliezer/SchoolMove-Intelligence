"""Fingerprint template enrolment management (metadata only).

The backend never accepts or stores raw fingerprint images. It records only the
sensor's matched template id, optional device id, status and timestamps.
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.fingerprint_access import (
    get_visible_enrollment,
    require_fingerprint_reader,
    fingerprint_query_for,
)
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.common import EnrollmentStatus, UserRole, utcnow
from app.models.events import FingerprintEnrollment
from app.models.student import Student
from app.models.user import User
from app.schemas.fingerprints import (
    FingerprintEnrollmentCreate,
    FingerprintEnrollmentListResponse,
    FingerprintEnrollmentResponse,
    FingerprintEnrollmentUpdate,
)
from app.services.fingerprints import enrollment_to_response

router = APIRouter(prefix="/fingerprint-enrollments", tags=["fingerprint enrolments"])

admin_only = require_roles(UserRole.ADMIN)


def _validate_student(db: Session, student_id: int) -> None:
    if db.get(Student, student_id) is None:
        raise HTTPException(status_code=422, detail="student_id must reference a student")


def _ensure_template_available(
    db: Session,
    sensor_template_id: str,
    sensor_device_id: str | None,
    exclude_id: int | None = None,
) -> None:
    query = select(FingerprintEnrollment).where(
        FingerprintEnrollment.sensor_template_id == sensor_template_id,
        (
            FingerprintEnrollment.sensor_device_id.is_(None)
            if sensor_device_id is None
            else FingerprintEnrollment.sensor_device_id == sensor_device_id
        ),
    )
    if exclude_id is not None:
        query = query.where(FingerprintEnrollment.id != exclude_id)
    if db.scalar(query) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That sensor template is already enrolled on this device",
        )


def _apply_status(enrollment: FingerprintEnrollment, status_value: EnrollmentStatus) -> None:
    enrollment.status = status_value
    if status_value is EnrollmentStatus.PENDING:
        enrollment.enrolled_at = None
        enrollment.disabled_at = None
    elif status_value is EnrollmentStatus.ENROLLED:
        if enrollment.enrolled_at is None:
            enrollment.enrolled_at = utcnow()
        enrollment.disabled_at = None
    elif status_value is EnrollmentStatus.DISABLED and enrollment.disabled_at is None:
        enrollment.disabled_at = utcnow()


def _save_enrollment(db: Session, enrollment: FingerprintEnrollment) -> FingerprintEnrollmentResponse:
    db.commit()
    db.refresh(enrollment)
    return enrollment_to_response(enrollment)


@router.get(
    "",
    response_model=FingerprintEnrollmentListResponse,
    summary="List fingerprint enrolments (scoped by role)",
)
def list_enrollments(
    q: str | None = Query(default=None, max_length=100),
    status_filter: EnrollmentStatus | None = Query(default=None, alias="status"),
    student_id: int | None = Query(default=None, gt=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_fingerprint_reader),
    db: Session = Depends(get_db),
) -> FingerprintEnrollmentListResponse:
    query = fingerprint_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.join(Student, Student.id == FingerprintEnrollment.student_id).where(
            or_(
                Student.student_code.ilike(pattern),
                Student.first_name.ilike(pattern),
                Student.last_name.ilike(pattern),
                FingerprintEnrollment.sensor_template_id.ilike(pattern),
                FingerprintEnrollment.sensor_device_id.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.where(FingerprintEnrollment.status == status_filter)
    if student_id is not None:
        query = query.where(FingerprintEnrollment.student_id == student_id)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    enrollments = db.scalars(
        query.order_by(FingerprintEnrollment.id.desc()).limit(limit).offset(offset)
    ).all()
    return FingerprintEnrollmentListResponse(
        items=[enrollment_to_response(item) for item in enrollments],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{enrollment_id}",
    response_model=FingerprintEnrollmentResponse,
    summary="Fingerprint enrolment details",
)
def read_enrollment(
    enrollment_id: int,
    user: User = Depends(require_fingerprint_reader),
    db: Session = Depends(get_db),
) -> FingerprintEnrollmentResponse:
    return enrollment_to_response(get_visible_enrollment(db, enrollment_id, user))


@router.post(
    "",
    response_model=FingerprintEnrollmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Enrol a student's sensor template (administrator only)",
)
def create_enrollment(
    payload: FingerprintEnrollmentCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> FingerprintEnrollmentResponse:
    data = payload.model_dump()
    _validate_student(db, data["student_id"])
    _ensure_template_available(db, data["sensor_template_id"], data["sensor_device_id"])
    enrollment = FingerprintEnrollment(**data)
    _apply_status(enrollment, enrollment.status)
    db.add(enrollment)
    return _save_enrollment(db, enrollment)


@router.patch(
    "/{enrollment_id}",
    response_model=FingerprintEnrollmentResponse,
    summary="Update a fingerprint enrolment (administrator only)",
)
def update_enrollment(
    enrollment_id: int,
    payload: FingerprintEnrollmentUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> FingerprintEnrollmentResponse:
    enrollment = db.get(FingerprintEnrollment, enrollment_id)
    if enrollment is None:
        raise HTTPException(status_code=404, detail="Fingerprint enrolment not found")

    changes = payload.model_dump(exclude_unset=True)
    if changes.get("sensor_template_id", "sentinel") is None or changes.get("status", "sentinel") is None:
        raise HTTPException(
            status_code=422, detail="sensor_template_id and status cannot be null"
        )

    target_template = changes.get("sensor_template_id", enrollment.sensor_template_id)
    target_device = changes.get("sensor_device_id", enrollment.sensor_device_id)
    _ensure_template_available(db, target_template, target_device, exclude_id=enrollment.id)
    for field, value in changes.items():
        setattr(enrollment, field, value)
    _apply_status(enrollment, enrollment.status)
    return _save_enrollment(db, enrollment)


@router.delete(
    "/{enrollment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a fingerprint enrolment (administrator only)",
)
def delete_enrollment(
    enrollment_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    enrollment = db.get(FingerprintEnrollment, enrollment_id)
    if enrollment is None:
        raise HTTPException(status_code=404, detail="Fingerprint enrolment not found")
    try:
        db.delete(enrollment)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Fingerprint enrolment is referenced by boarding events and cannot be deleted",
        ) from exc
