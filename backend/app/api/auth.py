"""Authentication endpoints: login, OAuth2 token grant and current user."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_active_user
from app.core.security import create_access_token, dummy_password_hash, verify_password
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["auth"])


def _invalid_credentials() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Incorrect username or password",
        headers={"WWW-Authenticate": "Bearer"},
    )


def authenticate(db: Session, username: str, password: str) -> User | None:
    """Verify credentials; always run one bcrypt check to avoid user enumeration timing."""
    user = db.scalar(select(User).where(func.lower(User.username) == username.lower()))
    if user is None:
        verify_password(password, dummy_password_hash())
        return None
    if not user.is_active or not verify_password(password, user.password_hash):
        return None
    return user


def _token_response(user: User) -> TokenResponse:
    token, expires_in = create_access_token(user.id, user.role)
    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Sign in with JSON credentials",
)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = authenticate(db, payload.username, payload.password)
    if user is None:
        raise _invalid_credentials()
    return _token_response(user)


@router.post(
    "/token",
    response_model=TokenResponse,
    summary="OAuth2 password grant (used by Swagger Authorize)",
)
def login_oauth2(
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
) -> TokenResponse:
    user = authenticate(db, form.username, form.password)
    if user is None:
        raise _invalid_credentials()
    return _token_response(user)


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Current authenticated user",
)
def read_current_user(user: User = Depends(get_current_active_user)) -> UserResponse:
    return UserResponse.model_validate(user)
