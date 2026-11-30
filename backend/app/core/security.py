"""Password hashing and signed JWT access tokens."""

from datetime import datetime, timedelta, timezone
from functools import lru_cache

import bcrypt
import jwt
from jwt import PyJWTError

from app.core.config import Settings, get_settings
from app.models.common import UserRole
from app.schemas.auth import TokenPayload

JWT_ALGORITHM = "HS256"
TOKEN_ISSUER = "schoolmove-intelligence"
ACCESS_TOKEN_TYPE = "access"
MAX_PASSWORD_BYTES = 72  # bcrypt silently ignores bytes beyond this limit.


def hash_password(password: str) -> str:
    """Hash a password with a fresh bcrypt salt."""
    raw = password.encode("utf-8")
    if len(raw) > MAX_PASSWORD_BYTES:
        raise ValueError(f"Password must not exceed {MAX_PASSWORD_BYTES} bytes.")
    return bcrypt.hashpw(raw, bcrypt.gensalt()).decode("ascii")


def verify_password(password: str, password_hash: str) -> bool:
    """Return True when the password matches the stored bcrypt hash."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("ascii"))
    except (ValueError, TypeError):
        return False


@lru_cache(maxsize=1)
def dummy_password_hash() -> str:
    """Used for a comparable hashing round when a username does not exist."""
    return hash_password("unused-dummy-password")


def create_access_token(
    user_id: int,
    role: UserRole,
    *,
    expires_delta: timedelta | None = None,
    settings: Settings | None = None,
) -> tuple[str, int]:
    """Return (encoded token, lifetime in seconds) for an authenticated user."""
    settings = settings or get_settings()
    lifetime = expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    now = datetime.now(timezone.utc)
    expires_at = now + lifetime
    payload = {
        "sub": str(user_id),
        "role": role.value,
        "type": ACCESS_TOKEN_TYPE,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "iss": TOKEN_ISSUER,
    }
    token = jwt.encode(payload, settings.secret_key, algorithm=JWT_ALGORITHM)
    return token, int(lifetime.total_seconds())


def decode_access_token(token: str, *, settings: Settings | None = None) -> TokenPayload:
    """Validate signature, issuer, expiry and required claims; raise on failure."""
    settings = settings or get_settings()
    claims = jwt.decode(
        token,
        settings.secret_key,
        algorithms=[JWT_ALGORITHM],
        issuer=TOKEN_ISSUER,
        options={"require": ["sub", "role", "type", "iat", "exp"]},
    )
    payload = TokenPayload.model_validate(claims)
    if payload.type != ACCESS_TOKEN_TYPE:
        raise jwt.InvalidTokenError("Expected an access token")
    return payload


__all__ = [
    "PyJWTError",
    "create_access_token",
    "decode_access_token",
    "dummy_password_hash",
    "hash_password",
    "verify_password",
]
