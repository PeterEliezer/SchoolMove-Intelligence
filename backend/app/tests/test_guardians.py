"""Tests for guardian management and guardian self-service access."""

import pytest

from app.models.common import UserRole
from app.models.guardian import Guardian, StudentGuardian
from app.models.student import Student

PASSWORD = "test-password-123"


def guardian_payload(**overrides):
    payload = {"name": "Aline's Mother", "phone": "0780000001", "email": "mother@example.test"}
    payload.update(overrides)
    return payload


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("guardians-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def create_guardian(client, headers, **overrides):
    response = client.post("/api/guardians", headers=headers, json=guardian_payload(**overrides))
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_create_list_update_and_delete_guardians(client, admin_headers):
    created = create_guardian(client, admin_headers)

    assert created["name"] == "Aline's Mother"
    assert created["students"] == []

    listing = client.get("/api/guardians", headers=admin_headers, params={"q": "ALINE"})
    assert listing.status_code == 200
    assert listing.json()["total"] == 1

    updated = client.patch(
        f"/api/guardians/{created['id']}",
        headers=admin_headers,
        json={"phone": "0781111111"},
    )
    assert updated.status_code == 200
    assert updated.json()["phone"] == "0781111111"

    assert client.delete(f"/api/guardians/{created['id']}", headers=admin_headers).status_code == 204
    assert client.get(f"/api/guardians/{created['id']}", headers=admin_headers).status_code == 404


def test_guardian_user_link_validation(client, admin_headers, create_user):
    guardian_user = create_user("linked-parent", PASSWORD, UserRole.GUARDIAN)
    admin_user = create_user("not-a-parent", PASSWORD, UserRole.ADMIN)

    created = create_guardian(client, admin_headers, user_id=guardian_user.id)
    assert created["user_id"] == guardian_user.id

    duplicate = client.post(
        "/api/guardians", headers=admin_headers, json=guardian_payload(user_id=guardian_user.id)
    )
    assert duplicate.status_code == 409

    wrong_role = client.post(
        "/api/guardians", headers=admin_headers, json=guardian_payload(user_id=admin_user.id)
    )
    assert wrong_role.status_code == 422


def test_guardian_can_read_own_profile_and_children(
    client, db_session, create_user, bearer_token
):
    guardian_user = create_user("self-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="Self Parent", phone="0782222222", user_id=guardian_user.id)
    student = Student(student_code="STU-200", first_name="Kid", last_name="One")
    db_session.add_all([guardian, student])
    db_session.commit()
    db_session.add(StudentGuardian(student_id=student.id, guardian_id=guardian.id, is_primary=True))
    db_session.commit()

    headers = bearer_token(guardian_user, PASSWORD)
    profile = client.get("/api/guardians/me", headers=headers)
    assert profile.status_code == 200
    assert profile.json()["name"] == "Self Parent"
    assert [item["student_code"] for item in profile.json()["students"]] == ["STU-200"]

    assert client.get("/api/students", headers=headers).json()["total"] == 1
    assert client.get("/api/guardians", headers=headers).status_code == 403


def test_unlinked_guardian_and_driver_access(client, create_user, bearer_token):
    guardian_user = create_user("empty-parent", PASSWORD, UserRole.GUARDIAN)
    headers = bearer_token(guardian_user, PASSWORD)
    assert client.get("/api/guardians/me", headers=headers).status_code == 404

    driver = bearer_token(create_user("guardian-driver", PASSWORD, UserRole.DRIVER), PASSWORD)
    assert client.get("/api/guardians", headers=driver).status_code == 403
    assert client.get("/api/guardians/me", headers=driver).status_code == 403
    assert client.get("/api/guardians").status_code == 401
