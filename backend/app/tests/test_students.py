"""Tests for student management and guardian-scoped reads."""

from datetime import date, timedelta

import pytest

from app.models.common import UserRole
from app.models.guardian import Guardian, StudentGuardian

PASSWORD = "test-password-123"


def student_payload(code: str = "STU-001", **overrides):
    payload = {
        "student_code": code,
        "first_name": "Aline",
        "last_name": "Uwimana",
        "class_name": "P4",
        "date_of_birth": "2016-05-12",
    }
    payload.update(overrides)
    return payload


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("students-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def create_student(client, headers, code="STU-001", **overrides):
    response = client.post("/api/students", headers=headers, json=student_payload(code, **overrides))
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_create_list_and_read_students(client, admin_headers):
    created = create_student(client, admin_headers)

    assert created["student_code"] == "STU-001"
    assert created["status"] == "active"
    assert created["date_of_birth"] == "2016-05-12"
    assert created["guardians"] == []
    assert "password" not in created

    listing = client.get("/api/students", headers=admin_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == created["id"]

    detail = client.get(f"/api/students/{created['id']}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["first_name"] == "Aline"


def test_student_code_is_unique_and_dates_cannot_be_in_the_future(client, admin_headers):
    create_student(client, admin_headers, "STU-001")

    duplicate = client.post(
        "/api/students", headers=admin_headers, json=student_payload("stu-001")
    )
    assert duplicate.status_code == 409

    future = (date.today() + timedelta(days=1)).isoformat()
    invalid = client.post(
        "/api/students",
        headers=admin_headers,
        json=student_payload("STU-002", date_of_birth=future),
    )
    assert invalid.status_code == 422


def test_update_search_and_status_filter(client, admin_headers):
    first = create_student(client, admin_headers, "STU-001")
    second = create_student(client, admin_headers, "STU-002", first_name="Jean")

    updated = client.patch(
        f"/api/students/{first['id']}",
        headers=admin_headers,
        json={"class_name": "P5", "status": "inactive"},
    )
    assert updated.status_code == 200
    assert updated.json()["class_name"] == "P5"
    assert updated.json()["student_code"] == "STU-001"

    search = client.get("/api/students", headers=admin_headers, params={"q": "JEAN"})
    assert [item["id"] for item in search.json()["items"]] == [second["id"]]

    filtered = client.get(
        "/api/students", headers=admin_headers, params={"status": "inactive"}
    )
    assert [item["id"] for item in filtered.json()["items"]] == [first["id"]]

    paged = client.get(
        "/api/students", headers=admin_headers, params={"limit": 1, "offset": 1}
    )
    assert paged.json()["total"] == 2
    assert len(paged.json()["items"]) == 1


def test_guardian_sees_only_linked_children(client, create_user, bearer_token, db_session):
    parent_user = create_user("scope-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="Parent One", phone="0780000001", user_id=parent_user.id)
    db_session.add(guardian)
    db_session.commit()

    admin = bearer_token(create_user("scope-admin", PASSWORD, UserRole.ADMIN), PASSWORD)
    mine = create_student(client, admin, "STU-100")
    other = create_student(client, admin, "STU-101")

    db_session.add(
        StudentGuardian(student_id=mine["id"], guardian_id=guardian.id, is_primary=True)
    )
    db_session.commit()

    headers = bearer_token(parent_user, PASSWORD)
    listing = client.get("/api/students", headers=headers)
    assert listing.status_code == 200
    assert [item["id"] for item in listing.json()["items"]] == [mine["id"]]
    assert client.get(f"/api/students/{mine['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/students/{other['id']}", headers=headers).status_code == 404


def test_driver_and_anonymous_users_cannot_read_students(client, create_user, bearer_token):
    driver = bearer_token(create_user("students-driver", PASSWORD, UserRole.DRIVER), PASSWORD)
    assert client.get("/api/students", headers=driver).status_code == 403
    assert client.get("/api/students").status_code == 401


def test_guardian_links_and_unlinks(client, admin_headers, db_session):
    student = create_student(client, admin_headers)
    parent_a = Guardian(name="Mother", phone="0780000010")
    parent_b = Guardian(name="Father", phone="0780000011")
    db_session.add_all([parent_a, parent_b])
    db_session.commit()

    linked = client.post(
        f"/api/students/{student['id']}/guardians",
        headers=admin_headers,
        json={"guardian_id": parent_a.id, "relationship_label": "mother", "is_primary": True},
    )
    assert linked.status_code == 201
    assert linked.json()["is_primary"] is True

    duplicate = client.post(
        f"/api/students/{student['id']}/guardians",
        headers=admin_headers,
        json={"guardian_id": parent_a.id},
    )
    assert duplicate.status_code == 409

    second = client.post(
        f"/api/students/{student['id']}/guardians",
        headers=admin_headers,
        json={"guardian_id": parent_b.id, "is_primary": True},
    )
    assert second.status_code == 201

    guardians = client.get(f"/api/students/{student['id']}/guardians", headers=admin_headers)
    assert [item["name"] for item in guardians.json()] == ["Father", "Mother"]
    assert [item["is_primary"] for item in guardians.json()] == [True, False]

    detail = client.get(f"/api/students/{student['id']}", headers=admin_headers)
    assert detail.json()["guardians"][0]["relationship_label"] is None

    removed = client.delete(
        f"/api/students/{student['id']}/guardians/{parent_b.id}", headers=admin_headers
    )
    assert removed.status_code == 204
    assert len(client.get(f"/api/students/{student['id']}/guardians", headers=admin_headers).json()) == 1


def test_admin_can_delete_student(client, admin_headers):
    student = create_student(client, admin_headers)

    assert client.delete(f"/api/students/{student['id']}", headers=admin_headers).status_code == 204
    assert client.delete(f"/api/students/{student['id']}", headers=admin_headers).status_code == 404
