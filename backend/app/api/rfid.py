"""RFID card management.

One card UID maps to exactly one student. Administrators create, replace and
disable cards; guardians can read cards for their own children. The device API
uses the same table when resolving a scan.
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.rfid_access import get_visible_card, require_rfid_reader, rfid_query_for
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.common import EnrollmentStatus, UserRole, utcnow
from app.models.events import RfidCard
from app.models.student import Student
from app.models.user import User
from app.schemas.rfid import (
    RfidCardCreate,
    RfidCardListResponse,
    RfidCardResponse,
    RfidCardUpdate,
)
from app.services.rfid import card_to_response

router = APIRouter(prefix="/rfid-cards", tags=["RFID cards"])

admin_only = require_roles(UserRole.ADMIN)


def _validate_student(db: Session, student_id: int) -> None:
    if db.get(Student, student_id) is None:
        raise HTTPException(status_code=422, detail="student_id must reference a student")


def _ensure_uid_available(db: Session, uid: str, exclude_id: int | None = None) -> None:
    query = select(RfidCard).where(RfidCard.uid == uid)
    if exclude_id is not None:
        query = query.where(RfidCard.id != exclude_id)
    if db.scalar(query) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That RFID UID is already linked to a student",
        )


def _ensure_one_active_card(
    db: Session, student_id: int, status_value: EnrollmentStatus, exclude_id: int | None = None
) -> None:
    if status_value is not EnrollmentStatus.ENROLLED:
        return
    query = select(RfidCard).where(
        RfidCard.student_id == student_id,
        RfidCard.status == EnrollmentStatus.ENROLLED,
    )
    if exclude_id is not None:
        query = query.where(RfidCard.id != exclude_id)
    if db.scalar(query) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This student already has an active RFID card; disable it before assigning another",
        )


def _apply_status(card: RfidCard, status_value: EnrollmentStatus) -> None:
    card.status = status_value
    if status_value is EnrollmentStatus.PENDING:
        card.assigned_at = None
        card.disabled_at = None
    elif status_value is EnrollmentStatus.ENROLLED:
        if card.assigned_at is None:
            card.assigned_at = utcnow()
        card.disabled_at = None
    elif status_value is EnrollmentStatus.DISABLED and card.disabled_at is None:
        card.disabled_at = utcnow()


def _save_card(db: Session, card: RfidCard) -> RfidCardResponse:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That RFID UID is already linked to a student",
        ) from exc
    db.refresh(card)
    return card_to_response(card)


@router.get(
    "",
    response_model=RfidCardListResponse,
    summary="List RFID cards (scoped by role)",
)
def list_cards(
    q: str | None = Query(default=None, max_length=100),
    status_filter: EnrollmentStatus | None = Query(default=None, alias="status"),
    student_id: int | None = Query(default=None, gt=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_rfid_reader),
    db: Session = Depends(get_db),
) -> RfidCardListResponse:
    query = rfid_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.join(Student, Student.id == RfidCard.student_id).where(
            or_(
                Student.student_code.ilike(pattern),
                Student.first_name.ilike(pattern),
                Student.last_name.ilike(pattern),
                RfidCard.uid.ilike(pattern),
                RfidCard.label.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.where(RfidCard.status == status_filter)
    if student_id is not None:
        query = query.where(RfidCard.student_id == student_id)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    cards = db.scalars(
        query.order_by(RfidCard.id.desc()).limit(limit).offset(offset)
    ).all()
    return RfidCardListResponse(
        items=[card_to_response(card) for card in cards],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{card_id}",
    response_model=RfidCardResponse,
    summary="RFID card details",
)
def read_card(
    card_id: int,
    user: User = Depends(require_rfid_reader),
    db: Session = Depends(get_db),
) -> RfidCardResponse:
    return card_to_response(get_visible_card(db, card_id, user))


@router.post(
    "",
    response_model=RfidCardResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Link an RFID card to a student (administrator only)",
)
def create_card(
    payload: RfidCardCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> RfidCardResponse:
    data = payload.model_dump()
    _validate_student(db, data["student_id"])
    _ensure_uid_available(db, data["uid"])
    _ensure_one_active_card(db, data["student_id"], data["status"])
    card = RfidCard(**data)
    _apply_status(card, card.status)
    db.add(card)
    return _save_card(db, card)


@router.patch(
    "/{card_id}",
    response_model=RfidCardResponse,
    summary="Replace or disable an RFID card (administrator only)",
)
def update_card(
    card_id: int,
    payload: RfidCardUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> RfidCardResponse:
    card = db.get(RfidCard, card_id)
    if card is None:
        raise HTTPException(status_code=404, detail="RFID card not found")

    changes = payload.model_dump(exclude_unset=True)
    if changes.get("uid", "sentinel") is None or changes.get("status", "sentinel") is None:
        raise HTTPException(status_code=422, detail="uid and status cannot be null")

    target_uid = changes.get("uid", card.uid)
    target_status = changes.get("status", card.status)
    _ensure_uid_available(db, target_uid, exclude_id=card.id)
    _ensure_one_active_card(db, card.student_id, target_status, exclude_id=card.id)
    for field, value in changes.items():
        setattr(card, field, value)
    _apply_status(card, card.status)
    return _save_card(db, card)


@router.delete(
    "/{card_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an RFID card (administrator only)",
)
def delete_card(
    card_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    card = db.get(RfidCard, card_id)
    if card is None:
        raise HTTPException(status_code=404, detail="RFID card not found")
    db.delete(card)
    db.commit()
