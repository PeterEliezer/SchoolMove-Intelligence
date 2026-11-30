"""Tests for password hashing, JWT issuing and authenticated access."""

from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import (
    TOKEN_ISSUER,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.models.common import UserRole
from app.models.user import User


def test_password_hashes_are_salted_and_verifiable():
    first = hash_password("correct horse battery staple")
    second = hash_password("correct horse battery staple")

    assert first != second
    assert first.startswith("$2")
    assert "correct horse" not in first
    assert verify_password("correct horse battery staple", first) is True
    assert verify_password("wrong password", first) is False
    assert verify_password("anything", "not-a-bcrypt-hash") is False


def test_login_returns_signed_token_with_identity_and_role(client, create_user):
    user = create_user("admin", "s3cret-password", UserRole.ADMIN)

    response = client.post(
        "/api/auth/login", json={"username": "admin", "password": "s3cret-password"}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == get_settings().access_token_expire_minutes * 60
    assert body["user"] == {
        "id": user.id,
        "username": "admin",
        "email": "admin@example.test",
        "role": "admin",
        "is_active": True,
    }

    payload = decode_access_token(body["access_token"])
    assert payload.sub == str(user.id)
    assert payload.role is UserRole.ADMIN


def test_oauth2_token_endpoint_accepts_form_data(client, create_user):
    create_user("driver", "s3cret-password", UserRole.DRIVER)

    response = client.post(
        "/api/auth/token", data={"username": "driver", "password": "s3cret-password"}
    )

    assert response.status_code == 200
    assert response.json()["user"]["role"] == "driver"


def test_login_rejects_bad_credentials_and_inactive_accounts(client, create_user):
    create_user("parent", "s3cret-password", UserRole.GUARDIAN)
    create_user("disabled", "s3cret-password", UserRole.DRIVER, is_active=False)

    for username, password in [
        ("parent", "wrong-password"),
        ("unknown-user", "s3cret-password"),
        ("disabled", "s3cret-password"),
    ]:
        response = client.post(
            "/api/auth/login", json={"username": username, "password": password}
        )
        assert response.status_code == 401
        assert response.json()["detail"] == "Incorrect username or password"
        assert response.headers["www-authenticate"] == "Bearer"


def test_current_user_endpoint_requires_valid_token(client, create_user):
    user = create_user("guardian", "s3cret-password")
    token, _ = create_access_token(user.id, user.role)

    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json()["username"] == "guardian"

    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_expired_and_wrong_type_tokens_are_rejected(client, create_user, db_session):
    user = create_user("driver", "s3cret-password", UserRole.DRIVER)
    key = get_settings().secret_key
    past = datetime.now(timezone.utc) - timedelta(minutes=5)
    future = datetime.now(timezone.utc) + timedelta(minutes=30)

    expired = jwt.encode(
        {
            "sub": str(user.id),
            "role": "driver",
            "type": "access",
            "iss": TOKEN_ISSUER,
            "iat": int(past.timestamp()),
            "exp": int(past.timestamp()),
        },
        key,
        algorithm="HS256",
    )
    wrong_type = jwt.encode(
        {
            "sub": str(user.id),
            "role": "driver",
            "type": "refresh",
            "iss": TOKEN_ISSUER,
            "iat": int(datetime.now(timezone.utc).timestamp()),
            "exp": int(future.timestamp()),
        },
        key,
        algorithm="HS256",
    )

    for token in (expired, wrong_type):
        response = client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {token}"}
        )
        assert response.status_code == 401


def test_token_for_deleted_user_is_rejected(client, create_user, db_session):
    user = create_user("temporary", "s3cret-password", UserRole.GUARDIAN)
    token, _ = create_access_token(user.id, user.role)
    db_session.delete(user)
    db_session.commit()

    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert db_session.scalar(select(User).where(User.username == "temporary")) is None
