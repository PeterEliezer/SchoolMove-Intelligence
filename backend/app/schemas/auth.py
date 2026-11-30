"""Request and response schemas for authentication and user management."""

from pydantic import BaseModel, ConfigDict, Field

from app.models.common import UserRole


class UserResponse(BaseModel):
    """Public representation of a user. Never includes the password hash."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    role: UserRole
    is_active: bool


class LoginRequest(BaseModel):
    """JSON login body (also mirrored by the OAuth2 form endpoint)."""

    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=72)


class TokenResponse(BaseModel):
    """Access token plus the minimal user context needed by the frontend."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


class UserCreateRequest(BaseModel):
    """Admin-only payload for creating another user."""

    username: str = Field(min_length=3, max_length=80, pattern=r"^[A-Za-z0-9_.-]+$")
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=72)
    role: UserRole = UserRole.GUARDIAN


class TokenPayload(BaseModel):
    """Claims extracted from a verified JWT access token."""

    sub: str
    role: UserRole
    type: str
    iat: int
    exp: int
