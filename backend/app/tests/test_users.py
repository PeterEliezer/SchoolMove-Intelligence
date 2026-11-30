"""Tests for administrator-only user management."""

from app.models.common import UserRole


def test_admin_can_list_and_create_users(client, auth_headers):
    headers = auth_headers(UserRole.ADMIN)

    listing = client.get("/api/users", headers=headers)
    assert listing.status_code == 200
    assert len(listing.json()) == 1

    created = client.post(
        "/api/users",
        headers=headers,
        json={
            "username": "new-driver",
            "email": "new-driver@example.test",
            "password": "a-strong-password",
            "role": "driver",
        },
    )
    assert created.status_code == 201
    assert created.json()["role"] == "driver"
    assert "password" not in created.json()
    assert len(client.get("/api/users", headers=headers).json()) == 2


def test_non_admins_cannot_use_user_management(client, auth_headers):
    for role in (UserRole.DRIVER, UserRole.GUARDIAN):
        headers = auth_headers(role)
        assert client.get("/api/users", headers=headers).status_code == 403
        assert client.post("/api/users", headers=headers, json={}).status_code == 403

    assert client.get("/api/users").status_code == 401


def test_duplicate_username_or_email_is_rejected(client, auth_headers):
    headers = auth_headers(UserRole.ADMIN)
    payload = {
        "username": "duplicate",
        "email": "duplicate@example.test",
        "password": "a-strong-password",
    }
    assert client.post("/api/users", headers=headers, json=payload).status_code == 201

    duplicate = client.post("/api/users", headers=headers, json=payload)
    assert duplicate.status_code == 409


def test_created_user_can_sign_in(client, auth_headers):
    headers = auth_headers(UserRole.ADMIN)
    created = client.post(
        "/api/users",
        headers=headers,
        json={
            "username": "fresh-parent",
            "email": "fresh-parent@example.test",
            "password": "a-strong-password",
            "role": "guardian",
        },
    )
    assert created.status_code == 201

    response = client.post(
        "/api/auth/login",
        json={"username": "fresh-parent", "password": "a-strong-password"},
    )
    assert response.status_code == 200
    assert response.json()["user"]["role"] == "guardian"
