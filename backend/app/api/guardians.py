"""Guardian management with an own-profile endpoint for guardian users."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.people_access import guardian_profile_for, require_people_reader
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.common import UserRole
from app.models.guardian import Guardian
from app.models.user import User
from app.schemas.people import (
    GuardianCreate,
    GuardianListResponse,
    GuardianResponse,
    GuardianUpdate,
)
from app.services.people import guardian_to_response

router = APIRouter(prefix="/guardians", tags=["guardians"])

admin_only = require_roles(UserRole.ADMIN)


def _validate_user_link(
    db: Session, user_id: int | None, current_guardian_id: int | None = None
) -> None:
    if user_id is None:
        return
    user = db.get(User, user_id)
    if user is None or user.role is not UserRole.GUARDIAN:
        raise HTTPException(
            status_code=422, detail="user_id must reference an existing guardian account"
        )
    existing = db.scalar(select(Guardian).where(Guardian.user_id == user_id))
    if existing is not None and existing.id != current_guardian_id:
        raise HTTPException(status_code=409, detail="This user already has a guardian profile")


@router.get("/me", response_model=GuardianResponse, summary="Own guardian profile")
def read_own_profile(
    user: User = Depends(require_people_reader),
    db: Session = Depends(get_db),
) -> GuardianResponse:
    guardian = guardian_profile_for(db, user)
    if guardian is None:
        raise HTTPException(status_code=404, detail="No guardian profile is linked to this account")
    return guardian_to_response(guardian)


@router.get("", response_model=GuardianListResponse, summary="List guardians (administrator only)")
def list_guardians(
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> GuardianListResponse:
    query = select(Guardian)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(Guardian.name.ilike(pattern), Guardian.phone.ilike(pattern))
        )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    guardians = db.scalars(query.order_by(Guardian.name).limit(limit).offset(offset)).all()
    return GuardianListResponse(
        items=[guardian_to_response(guardian) for guardian in guardians],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{guardian_id}", response_model=GuardianResponse, summary="Guardian details (administrator only)"
)
def read_guardian(
    guardian_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> GuardianResponse:
    guardian = db.get(Guardian, guardian_id)
    if guardian is None:
        raise HTTPException(status_code=404, detail="Guardian not found")
    return guardian_to_response(guardian)


@router.post(
    "",
    response_model=GuardianResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a guardian (administrator only)",
)
def create_guardian(
    payload: GuardianCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> GuardianResponse:
    _validate_user_link(db, payload.user_id)
    guardian = Guardian(**payload.model_dump())
    db.add(guardian)
    db.commit()
    db.refresh(guardian)
    return guardian_to_response(guardian)


@router.patch(
    "/{guardian_id}",
    response_model=GuardianResponse,
    summary="Update a guardian (administrator only)",
)
def update_guardian(
    guardian_id: int,
    payload: GuardianUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> GuardianResponse:
    guardian = db.get(Guardian, guardian_id)
    if guardian is None:
        raise HTTPException(status_code=404, detail="Guardian not found")

    changes = payload.model_dump(exclude_unset=True)
    if "user_id" in changes:
        _validate_user_link(db, changes["user_id"], guardian_id)
    for field, value in changes.items():
        setattr(guardian, field, value)
    db.commit()
    db.refresh(guardian)
    return guardian_to_response(guardian)


@router.delete(
    "/{guardian_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a guardian (administrator only)",
)
def delete_guardian(
    guardian_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    guardian = db.get(Guardian, guardian_id)
    if guardian is None:
        raise HTTPException(status_code=404, detail="Guardian not found")
    try:
        db.delete(guardian)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Guardian is referenced by other records and cannot be deleted"
        ) from exc
