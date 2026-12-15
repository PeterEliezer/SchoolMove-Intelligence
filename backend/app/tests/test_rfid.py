"""Tests for RFID card management and role-scoped reads."""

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


def card_payload(student_id: int, uid: str = "A1B2C3D4", **overrides):
    payload = {"student_id": student_id, "uid": uid, "label": "Blue school card"}
    payload.update(overrides)
    return payload


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("rfid-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def create_student(client, headers, code="STU-001", **overrides):
    response = client.post("/api/students", headers=headers, json=student_payload(code, **overrides))
    assert response.status_code == 201, response.text
    return response.json()


def create_card(client, headers, student_id, uid="A1B2C3D4", **overrides):
    response = client.post(
        "/api/rfid-cards", headers=headers, json=card_payload(student_id, uid, **overrides)
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_create_list_and_read_cards(client, admin_headers):
    student = create_student(client, admin_headers)
    created = create_card(client, admin_headers, student["id"])

    assert created["uid"] == "A1B2C3D4"
    assert created["status"] == "enrolled"
    assert created["student_id"] == student["id"]
    assert created["student"]["student_code"] == "STU-001"
    assert created["assigned_at"] is not None
    assert created["disabled_at"] is None

    listing = client.get("/api/rfid-cards", headers=admin_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["uid"] == "A1B2C3D4"

    detail = client.get(f"/api/rfid-cards/{created['id']}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["label"] == "Blue school card"


def test_uid_is_normalised_and_hexadecimal(client, admin_headers):
    student = create_student(client, admin_headers)
    created = create_card(client, admin_headers, student["id"], uid="a1:b2-c3_d4")

    assert created["uid"] == "A1B2C3D4"

    blank = client.post(
        "/api/rfid-cards", headers=admin_headers, json=card_payload(student["id"], "   ")
    )
    assert blank.status_code == 422

    non_hex = client.post(
        "/api/rfid-cards", headers=admin_headers, json=card_payload(student["id"], "ZZZZZZZZ")
    )
    assert non_hex.status_code == 422

    too_short = client.post(
        "/api/rfid-cards", headers=admin_headers, json=card_payload(student["id"], "ABC")
    )
    assert too_short.status_code == 422


def test_uid_is_globally_unique_and_student_must_exist(client, admin_headers):
    first = create_student(client, admin_headers, "STU-001")
    second = create_student(client, admin_headers, "STU-002")
    create_card(client, admin_headers, first["id"], uid="A1B2C3D4")

    duplicate = client.post(
        "/api/rfid-cards", headers=admin_headers, json=card_payload(second["id"], "a1b2c3d4")
    )
    assert duplicate.status_code == 409

    unknown_student = client.post(
        "/api/rfid-cards", headers=admin_headers, json=card_payload(9999, "DEADBEEF")
    )
    assert unknown_student.status_code == 422


def test_extra_fields_are_rejected(client, admin_headers):
    student = create_student(client, admin_headers)
    payload = card_payload(student["id"], "A1B2C3D4", card_secret="do-not-store")
    response = client.post("/api/rfid-cards", headers=admin_headers, json=payload)
    assert response.status_code == 422


def test_only_one_active_card_per_student(client, admin_headers):
    student = create_student(client, admin_headers)
    first = create_card(client, admin_headers, student["id"], uid="A1B2C3D4")

    second = client.post(
        "/api/rfid-cards", headers=admin_headers, json=card_payload(student["id"], "DEADBEEF")
    )
    assert second.status_code == 409

    disabled = client.patch(
        f"/api/rfid-cards/{first['id']}", headers=admin_headers, json={"status": "disabled"}
    )
    assert disabled.status_code == 200
    assert disabled.json()["disabled_at"] is not None

    replacement = client.post(
        "/api/rfid-cards", headers=admin_headers, json=card_payload(student["id"], "DEADBEEF")
    )
    assert replacement.status_code == 201

    reactivate = client.patch(
        f"/api/rfid-cards/{first['id']}",
        headers=admin_headers,
        json={"status": "enrolled"},
    )
    assert reactivate.status_code == 409


def test_status_bookkeeping_keeps_assignment_time(client, admin_headers):
    student = create_student(client, admin_headers)
    card = create_card(client, admin_headers, student["id"])
    assigned_at = card["assigned_at"]

    disabled = client.patch(
        f"/api/rfid-cards/{card['id']}", headers=admin_headers, json={"status": "disabled"}
    )
    assert disabled.status_code == 200
    body = disabled.json()
    assert body["assigned_at"] == assigned_at
    assert body["disabled_at"] is not None

    pending = client.patch(
        f"/api/rfid-cards/{card['id']}", headers=admin_headers, json={"status": "pending"}
    )
    assert pending.status_code == 200
    assert pending.json()["assigned_at"] is None
    assert pending.json()["disabled_at"] is None

    reenrolled = client.patch(
        f"/api/rfid-cards/{card['id']}", headers=admin_headers, json={"status": "enrolled"}
    )
    assert reenrolled.status_code == 200
    assert reenrolled.json()["assigned_at"] is not None
    assert reenrolled.json()["disabled_at"] is None


def test_patch_validation(client, admin_headers):
    student = create_student(client, admin_headers)
    card = create_card(client, admin_headers, student["id"])
    other = create_student(client, admin_headers, "STU-002")
    create_card(client, admin_headers, other["id"], uid="DEADBEEF")

    null_uid = client.patch(
        f"/api/rfid-cards/{card['id']}", headers=admin_headers, json={"uid": None}
    )
    assert null_uid.status_code == 422

    null_status = client.patch(
        f"/api/rfid-cards/{card['id']}", headers=admin_headers, json={"status": None}
    )
    assert null_status.status_code == 422

    conflict = client.patch(
        f"/api/rfid-cards/{card['id']}", headers=admin_headers, json={"uid": "DEADBEEF"}
    )
    assert conflict.status_code == 409

    missing = client.patch("/api/rfid-cards/9999", headers=admin_headers, json={"label": "x"})
    assert missing.status_code == 404


def test_delete_card(client, admin_headers):
    student = create_student(client, admin_headers)
    card = create_card(client, admin_headers, student["id"])

    deleted = client.delete(f"/api/rfid-cards/{card['id']}", headers=admin_headers)
    assert deleted.status_code == 204

    assert client.get(f"/api/rfid-cards/{card['id']}", headers=admin_headers).status_code == 404
    assert client.delete("/api/rfid-cards/9999", headers=admin_headers).status_code == 404


def test_filters_and_pagination(client, admin_headers):
    first = create_student(client, admin_headers, "STU-001")
    second = create_student(client, admin_headers, "STU-002")
    create_card(client, admin_headers, first["id"], uid="A1B2C3D4")
    create_card(client, admin_headers, second["id"], uid="DEADBEEF", label="Spare")

    by_student = client.get(
        f"/api/rfid-cards?student_id={first['id']}", headers=admin_headers
    )
    assert [item["uid"] for item in by_student.json()["items"]] == ["A1B2C3D4"]

    by_query = client.get("/api/rfid-cards?q=spare", headers=admin_headers)
    assert [item["uid"] for item in by_query.json()["items"]] == ["DEADBEEF"]

    paged = client.get("/api/rfid-cards?limit=1&offset=1", headers=admin_headers)
    assert paged.json()["total"] == 2
    assert len(paged.json()["items"]) == 1

    disabled_only = client.get("/api/rfid-cards?status=disabled", headers=admin_headers)
    assert disabled_only.json()["total"] == 0


def test_guardian_sees_only_linked_children(client, create_user, bearer_token, db_session):
    parent_user = create_user("rfid-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="Parent One", phone="0780000001", user_id=parent_user.id)
    db_session.add(guardian)
    db_session.commit()

    admin = bearer_token(create_user("rfid-scope-admin", PASSWORD, UserRole.ADMIN), PASSWORD)
    mine = create_student(client, admin, "STU-100")
    other = create_student(client, admin, "STU-101")
    mine_card = create_card(client, admin, mine["id"], uid="A1B2C3D4")
    create_card(client, admin, other["id"], uid="DEADBEEF")

    db_session.add(
        StudentGuardian(student_id=mine["id"], guardian_id=guardian.id, is_primary=True)
    )
    db_session.commit()

    headers = bearer_token(parent_user, PASSWORD)
    listing = client.get("/api/rfid-cards", headers=headers)
    assert listing.status_code == 200
    assert [item["id"] for item in listing.json()["items"]] == [mine_card["id"]]
    assert client.get(f"/api/rfid-cards/{mine_card['id']}", headers=headers).status_code == 200


def test_driver_and_anonymous_access_is_denied(client, admin_headers, create_user, bearer_token):
    student = create_student(client, admin_headers)
    card = create_card(client, admin_headers, student["id"])

    driver = bearer_token(create_user("rfid-driver", PASSWORD, UserRole.DRIVER), PASSWORD)
    assert client.get("/api/rfid-cards", headers=driver).status_code == 403
    assert client.get(f"/api/rfid-cards/{card['id']}", headers=driver).status_code == 403
    assert (
        client.post(
            "/api/rfid-cards", headers=driver, json=card_payload(student["id"], "0A0B0C0D")
        ).status_code
        == 403
    )

    assert client.get("/api/rfid-cards").status_code == 401
    assert client.post("/api/rfid-cards", json=card_payload(student["id"], "0A0B0C0D")).status_code == 401
