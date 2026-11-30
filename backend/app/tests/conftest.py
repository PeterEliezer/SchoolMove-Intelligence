"""Shared test fixtures backed by an isolated in-memory SQLite database."""

from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import hash_password
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models import User  # noqa: F401 - registers every table in Base.metadata
from app.models.common import UserRole


@pytest.fixture()
def db_engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture()
def db_session(db_engine) -> Session:
    factory = sessionmaker(bind=db_engine, expire_on_commit=False)
    with factory() as session:
        yield session


@pytest.fixture()
def client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


@pytest.fixture()
def create_user(db_session):
    """Create a persisted user with a real bcrypt password hash."""

    def _create(
        username: str,
        password: str,
        role: UserRole = UserRole.GUARDIAN,
        *,
        email: str | None = None,
        is_active: bool = True,
    ) -> User:
        user = User(
            username=username,
            email=email or f"{username}@example.test",
            password_hash=hash_password(password),
            role=role,
            is_active=is_active,
        )
        db_session.add(user)
        db_session.commit()
        db_session.refresh(user)
        return user

    return _create


@pytest.fixture()
def bearer_token(client):
    """Sign in an already-created user and return bearer headers."""

    def _headers(user: User, password: str) -> dict[str, str]:
        response = client.post(
            "/api/auth/login", json={"username": user.username, "password": password}
        )
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    return _headers


@pytest.fixture()
def auth_headers(client, create_user):
    """Return a helper that signs in as the given role and yields bearer headers."""

    def _headers(role: UserRole = UserRole.ADMIN) -> dict[str, str]:
        username = f"{role.value}-{uuid4().hex[:8]}"
        password = "test-password-123"
        create_user(username, password, role)
        response = client.post(
            "/api/auth/login", json={"username": username, "password": password}
        )
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    return _headers
