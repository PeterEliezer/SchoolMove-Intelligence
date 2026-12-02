"""Tests for fingerprint template enrolment metadata and role scoping."""

import pytest

from app.models.common import UserRole
from app.models.events import FingerprintEnrollment
from app.models.guardian import Guardian, StudentGuardian
from app.models.student import Student

PASSWORD = "test-password-123"


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("fingerprint-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def create_student(db_session, code: str) -> Student:
    student = Student(student_code=code, first_name="Aline", last_name="Uwimana")
    db_session.add(student)
    db_session.commit()
    db_session.refresh(student)
    return student


def enrollment_payload(student_id: int, template: str, **overrides):
    payload = {
        "student_id": student_id,
        "sensor_template_id": template,
        "sensor_device_id": "DEV-01",
    }
    payload.update(overrides)
    return payload


def create_enrollment(client, headers, student_id: int, template: str, **overrides):
    response = client.post(
        "/api/fingerprint-enrollments",
        headers=headers,
        json=enrollment_payload(student_id, template, **overrides),
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_create_list_and_read_enrollments(client, admin_headers, db_session):
    student = create_student(db_session, "STU-FP-001")
    created = create_enrollment(client, admin_headers, student.id, "TPL-001", status="pending")

    assert created["status"] == "pending"
    assert created["enrolled_at"] is None
    assert created["disabled_at"] is None
    assert created["sensor_device_id"] == "DEV-01"
    assert created["student"]["student_code"] == student.student_code
    assert created["student"]["first_name"] == student.first_name

    detail = client.get(f"/api/fingerprint-enrollments/{created['id']}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["sensor_template_id"] == "TPL-001"

    for params, expected in (
        ({"q": "STU-FP"}, [created["id"]]),
        ({"q": "TPL-001"}, [created["id"]]),
        ({"status": "pending"}, [created["id"]]),
        ({"student_id": student.id}, [created["id"]]),
    ):
        response = client.get(
            "/api/fingerprint-enrollments", headers=admin_headers, params=params
        )
        assert [item["id"] for item in response.json()["items"]] == expected

    paged = client.get(
        "/api/fingerprint-enrollments",
        headers=admin_headers,
        params={"limit": 1, "offset": 1},
    )
    assert paged.json()["total"] == 1
    assert paged.json()["items"] == []


def test_reference_template_validation_and_duplicates(client, admin_headers, db_session):
    student = create_student(db_session, "STU-FP-002")

    missing_student = client.post(
        "/api/fingerprint-enrollments",
        headers=admin_headers,
        json=enrollment_payload(999999, "TPL-MISSING"),
    )
    assert missing_student.status_code == 422

    blank_template = client.post(
        "/api/fingerprint-enrollments",
        headers=admin_headers,
        json=enrollment_payload(student.id, "   "),
    )
    assert blank_template.status_code == 422

    extra_field = client.post(
        "/api/fingerprint-enrollments",
        headers=admin_headers,
        json=enrollment_payload(student.id, "TPL-EXTRA") | {"raw_image": "base64"},
    )
    assert extra_field.status_code == 422

    first = create_enrollment(client, admin_headers, student.id, "TPL-DUPLICATE")
    duplicate = client.post(
        "/api/fingerprint-enrollments",
        headers=admin_headers,
        json=enrollment_payload(student.id, "TPL-DUPLICATE"),
    )
    assert duplicate.status_code == 409

    other_device = create_enrollment(
        client, admin_headers, student.id, "TPL-DUPLICATE", sensor_device_id="DEV-02"
    )
    assert other_device["sensor_device_id"] == "DEV-02"

    null_device = create_enrollment(
        client, admin_headers, student.id, "TPL-NULL", sensor_device_id=None
    )
    assert null_device["sensor_device_id"] is None
    duplicate_null = client.post(
        "/api/fingerprint-enrollments",
        headers=admin_headers,
        json=enrollment_payload(student.id, "TPL-NULL", sensor_device_id=None),
    )
    assert duplicate_null.status_code == 409
    assert first["id"] != other_device["id"]


def test_status_updates_set_timestamps_and_revalidate_references(
    client, admin_headers, db_session
):
    student = create_student(db_session, "STU-FP-003")
    enrollment = create_enrollment(client, admin_headers, student.id, "TPL-UPDATE")
    enrollment_id = enrollment["id"]

    enrolled = client.patch(
        f"/api/fingerprint-enrollments/{enrollment_id}",
        headers=admin_headers,
        json={"status": "enrolled"},
    )
    assert enrolled.status_code == 200
    assert enrolled.json()["status"] == "enrolled"
    assert enrolled.json()["enrolled_at"] is not None
    assert enrolled.json()["disabled_at"] is None

    disabled = client.patch(
        f"/api/fingerprint-enrollments/{enrollment_id}",
        headers=admin_headers,
        json={"status": "disabled"},
    )
    assert disabled.status_code == 200
    assert disabled.json()["status"] == "disabled"
    assert disabled.json()["disabled_at"] is not None
    assert disabled.json()["enrolled_at"] == enrolled.json()["enrolled_at"]

    pending = client.patch(
        f"/api/fingerprint-enrollments/{enrollment_id}",
        headers=admin_headers,
        json={"status": "pending"},
    )
    assert pending.json()["enrolled_at"] is None
    assert pending.json()["disabled_at"] is None

    cleared = client.patch(
        f"/api/fingerprint-enrollments/{enrollment_id}",
        headers=admin_headers,
        json={"sensor_device_id": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["sensor_device_id"] is None

    null_template = client.patch(
        f"/api/fingerprint-enrollments/{enrollment_id}",
        headers=admin_headers,
        json={"sensor_template_id": None},
    )
    assert null_template.status_code == 422

    other = create_enrollment(client, admin_headers, student.id, "TPL-OTHER", sensor_device_id="DEV-09")
    conflict = client.patch(
        f"/api/fingerprint-enrollments/{enrollment_id}",
        headers=admin_headers,
        json={"sensor_template_id": "TPL-OTHER", "sensor_device_id": "DEV-09"},
    )
    assert conflict.status_code == 409

    unknown = client.patch(
        "/api/fingerprint-enrollments/999999",
        headers=admin_headers,
        json={"status": "enrolled"},
    )
    assert unknown.status_code == 404
    assert other["id"] != enrollment_id


def test_role_scoping_for_enrollment_metadata(
    client, create_user, bearer_token, admin_headers, db_session
):
    own_student = create_student(db_session, "STU-FP-OWN")
    other_student = create_student(db_session, "STU-FP-OTHER")
    visible = create_enrollment(client, admin_headers, own_student.id, "TPL-VISIBLE")
    hidden = create_enrollment(client, admin_headers, other_student.id, "TPL-HIDDEN")

    parent = create_user("fingerprint-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="Parent", phone="0780000700", user_id=parent.id)
    db_session.add(guardian)
    db_session.commit()
    db_session.add(
        StudentGuardian(
            student_id=own_student.id, guardian_id=guardian.id, is_primary=True
        )
    )
    db_session.commit()
    guardian_headers = bearer_token(parent, PASSWORD)

    listing = client.get("/api/fingerprint-enrollments", headers=guardian_headers)
    assert [item["id"] for item in listing.json()["items"]] == [visible["id"]]
    assert (
        client.get(
            f"/api/fingerprint-enrollments/{visible['id']}", headers=guardian_headers
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"/api/fingerprint-enrollments/{hidden['id']}", headers=guardian_headers
        ).status_code
        == 404
    )

    forbidden_payload = enrollment_payload(own_student.id, "TPL-GUARDIAN")
    assert (
        client.post(
            "/api/fingerprint-enrollments",
            headers=guardian_headers,
            json=forbidden_payload,
        ).status_code
        == 403
    )

    driver = create_user("fingerprint-driver", PASSWORD, UserRole.DRIVER)
    driver_headers = bearer_token(driver, PASSWORD)
    assert client.get("/api/fingerprint-enrollments", headers=driver_headers).status_code == 403

    assert client.get("/api/fingerprint-enrollments").status_code == 401
    assert (
        client.post(
            "/api/fingerprint-enrollments",
            json=forbidden_payload,
        ).status_code
        == 401
    )


def test_admin_can_delete_enrollment_and_student_reference_guard(client, admin_headers, db_session):
    student = create_student(db_session, "STU-FP-DELETE")
    enrollment = create_enrollment(client, admin_headers, student.id, "TPL-DELETE")

    blocked = client.delete(f"/api/students/{student.id}", headers=admin_headers)
    assert blocked.status_code == 409
    assert db_session.get(Student, student.id) is not None

    deleted = client.delete(
        f"/api/fingerprint-enrollments/{enrollment['id']}", headers=admin_headers
    )
    assert deleted.status_code == 204
    assert db_session.get(FingerprintEnrollment, enrollment["id"]) is None
    assert (
        client.delete(
            f"/api/fingerprint-enrollments/{enrollment['id']}", headers=admin_headers
        ).status_code
        == 404
    )

    student_deleted = client.delete(f"/api/students/{student.id}", headers=admin_headers)
    assert student_deleted.status_code == 204
    assert db_session.get(Student, student.id) is None
