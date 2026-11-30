"""FastAPI dependencies for authenticated and role-restricted endpoints."""

from collections.abc import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.security import PyJWTError, decode_access_token
from app.database.session import get_db
from app.models.common import UserRole
from app.models.user import User

# Swagger's Authorize button uses this form endpoint; the frontend uses /api/auth/login.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token")

INVALID_CREDENTIALS = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the user referenced by a valid bearer token."""
    try:
        payload = decode_access_token(token)
        user_id = int(payload.sub)
    except (PyJWTError, ValueError, TypeError):
        raise INVALID_CREDENTIALS from None

    user = db.get(User, user_id)
    if user is None:
        raise INVALID_CREDENTIALS
    return user


def get_current_active_user(user: User = Depends(get_current_user)) -> User:
    """Reject disabled accounts even when their token is still valid."""
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is inactive",
        )
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[..., User]:
    """Build a dependency that permits only the given roles."""

    def check_role(user: User = Depends(get_current_active_user)) -> User:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions",
            )
        return user

    return check_role
