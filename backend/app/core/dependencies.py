"""FastAPI dependencies for authenticated and role-restricted endpoints."""

import secrets
from collections.abc import Callable

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import PyJWTError, decode_access_token
from app.database.session import get_db
from app.models.common import UserRole
from app.models.device import Device
from app.models.user import User
from app.services.devices import hash_device_token

# Swagger's Authorize button uses this form endpoint; the frontend uses /api/auth/login.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token")
optional_oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token", auto_error=False)

INVALID_CREDENTIALS = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)

INVALID_DEVICE_CREDENTIALS = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="A valid active device token is required",
    headers={"WWW-Authenticate": "Device"},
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


def get_current_device(
    x_device_token: str | None = Header(default=None, alias="X-Device-Token"),
    db: Session = Depends(get_db),
) -> Device:
    """Resolve the active device referenced by an opaque device token."""
    if not x_device_token:
        raise INVALID_DEVICE_CREDENTIALS
    device = db.scalar(
        select(Device).where(Device.token_hash == hash_device_token(x_device_token))
    )
    if device is None or not device.is_active:
        raise INVALID_DEVICE_CREDENTIALS
    return device


def require_device_provisioner(
    token: str | None = Depends(optional_oauth2_scheme),
    provisioning_key: str | None = Header(default=None, alias="X-Provisioning-Key"),
    db: Session = Depends(get_db),
) -> None:
    """Allow provisioning with an administrator session or the deployment key."""
    settings = get_settings()
    if (
        settings.device_provisioning_key
        and provisioning_key
        and secrets.compare_digest(provisioning_key, settings.device_provisioning_key)
    ):
        return

    if token:
        try:
            payload = decode_access_token(token)
            user = db.get(User, int(payload.sub))
        except (PyJWTError, ValueError, TypeError):
            user = None
        if user is not None and user.is_active and user.role is UserRole.ADMIN:
            return

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=(
            "Device registration requires an administrator session or a valid "
            "X-Provisioning-Key"
        ),
    )
