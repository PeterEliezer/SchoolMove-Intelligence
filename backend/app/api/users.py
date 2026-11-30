"""Administrator-only user management."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.dependencies import require_roles
from app.core.security import hash_password
from app.database.session import get_db
from app.models.common import UserRole
from app.models.user import User
from app.schemas.auth import UserCreateRequest, UserResponse

router = APIRouter(prefix="/users", tags=["users"])

admin_only = require_roles(UserRole.ADMIN)


@router.get(
    "",
    response_model=list[UserResponse],
    summary="List users (administrator only)",
)
def list_users(
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> list[User]:
    return list(db.scalars(select(User).order_by(User.id)))


@router.post(
    "",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user (administrator only)",
)
def create_user(
    payload: UserCreateRequest,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> User:
    existing = db.scalar(
        select(User).where(
            or_(
                func.lower(User.username) == payload.username.lower(),
                func.lower(User.email) == payload.email.lower(),
            )
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username or email is already registered",
        )

    try:
        password_hash = hash_password(payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    user = User(
        username=payload.username,
        email=payload.email,
        password_hash=password_hash,
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
