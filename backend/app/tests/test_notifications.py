"""Tests for guardian notifications, read state and role scoping."""

from datetime import date, datetime

import pytest

from app.models.bus import Bus, BusDriverAssignment
from app.models.common import (
    AssignmentStatus,
    TripStatus,
    TripType,
    UserRole,
)
from app.models.driver import Driver
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip as TripModel

PASSWORD = "test-password-123"


def create_bus(db_session, registration: str) -> Bus:
    bus = Bus(registration_number=registration, capacity=40)
    db_session.add(bus)
    db_session.commit()
    db_session.refresh(bus)
    return bus


def create_driver_profile(
    db_session, create_user, username="notify-driver", code="DRV-NOTIFY"
):
    user = create_user(username, PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=user.id, driver_code=code, phone="0780001300")
    db_session.add(driver)
    db_session.commit()
    db_session.refresh(driver)
    return user, driver


def create_guardian(
    db_session, create_user, username: str, name: str
) -> Guardian:
    user = create_user(username, PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(
        user_id=user.id, name=name, phone="0788000200", email=user.email
    )
    db_session.add(guardian)
    db_session.commit()
    db_session.refresh(guardian)
    return guardian


def create_student(db_session, code: str) -> Student:
    student = Student(student_code=code, first_name="Aline", last_name="Uwimana")
    db_session.add(student)
    db_session.commit()
    db_session.refresh(student)
    return student


def link_guardian(db_session, guardian: Guardian, student: Student) -> None:
    db_session.add(
        StudentGuardian(
            guardian_id=guardian.id, student_id=student.id, is_primary=True
        )
    )
    db_session.commit()


def assign_student(db_session, student: Student, route: Route, bus: Bus) -> None:
    db_session.add(
        StudentTransportAssignment(
            student_id=student.id,
            route_id=route.id,
            bus_id=bus.id,
            effective_date=date.today(),
            status=AssignmentStatus.ACTIVE,
        )
    )
    db_session.commit()


def create_trip(db_session, route: Route, bus: Bus, driver: Driver) -> TripModel:
    start = datetime.now().replace(microsecond=0)
    trip = TripModel(
        route_id=route.id,
        bus_id=bus.id,
        driver_id=driver.id,
        trip_type=TripType.MORNING,
        scheduled_start=start,
        actual_start=start,
        status=TripStatus.ACTIVE,
    )
    db_session.add(trip)
    db_session.commit()
    db_session.refresh(trip)
    return trip


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(
        create_user("notify-admin", PASSWORD, UserRole.ADMIN), PASSWORD
    )


def test_manual_notification_inbox_and_read_state(
    client, admin_headers, db_session, create_user, bearer_token
):
    guardian = create_guardian(db_session, create_user, "notify-parent", "Test Parent")
    other = create_guardian(db_session, create_user, "notify-other", "Other Parent")
    student = create_student(db_session, "STU-NOTIFY-001")
    other_student = create_student(db_session, "STU-NOTIFY-002")
    link_guardian(db_session, guardian, student)
    link_guardian(db_session, other, other_student)
    guardian_headers = bearer_token(guardian.user, PASSWORD)
    other_headers = bearer_token(other.user, PASSWORD)

    created = client.post(
        "/api/notifications",
        headers=admin_headers,
        json={"student_id": student.id, "message": "Bus 12 will depart ten minutes late."},
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["total"] == 1
    assert body["items"][0]["guardian_id"] == guardian.id
    assert body["items"][0]["delivery_status"] == "simulated"
    notification_id = body["items"][0]["id"]

    inbox = client.get("/api/notifications", headers=guardian_headers)
    assert inbox.status_code == 200, inbox.text
    assert inbox.json()["total"] == 1
    assert inbox.json()["unread"] == 1

    hidden = client.get("/api/notifications", headers=other_headers)
    assert hidden.status_code == 200
    assert hidden.json()["total"] == 0

    driver_denied = client.get(
        "/api/notifications", headers=admin_headers
    )
    assert driver_denied.status_code == 200

    marked = client.patch(
        f"/api/notifications/{notification_id}",
        headers=guardian_headers,
        json={"read": True},
    )
    assert marked.status_code == 200, marked.text
    assert marked.json()["read_at"] is not None

    unread = client.get(
        "/api/notifications", headers=guardian_headers, params={"unread": True}
    )
    assert unread.status_code == 200
    assert unread.json()["total"] == 0
    assert unread.json()["unread"] == 0

    all_read = client.post("/api/notifications/read-all", headers=guardian_headers)
    assert all_read.status_code == 200
    assert all_read.json()["updated"] == 0

    forbidden = client.patch(
        f"/api/notifications/{notification_id}",
        headers=other_headers,
        json={"read": True},
    )
    assert forbidden.status_code == 404


def test_trip_and_boarding_events_generate_notifications(
    client, admin_headers, db_session, create_user, bearer_token
):
    guardian = create_guardian(db_session, create_user, "notify-events", "Event Parent")
    student = create_student(db_session, "STU-NOTIFY-003")
    link_guardian(db_session, guardian, student)
    route = Route(name="Notification Loop")
    db_session.add(route)
    db_session.commit()
    db_session.refresh(route)
    bus = create_bus(db_session, "BUS-NOTIFY-001")
    _, driver = create_driver_profile(db_session, create_user)
    assign_student(db_session, student, route, bus)
    trip = create_trip(db_session, route, bus, driver)

    boarded = client.post(
        "/api/events/boarding",
        headers=admin_headers,
        json={"student_id": student.id, "trip_id": trip.id},
    )
    assert boarded.status_code == 201, boarded.text

    headers = bearer_token(guardian.user, PASSWORD)
    inbox = client.get("/api/notifications", headers=headers)
    assert inbox.status_code == 200, inbox.text
    items = inbox.json()["items"]
    assert any(item["notification_type"] == "boarding" for item in items)
    boarding_item = next(
        item for item in items if item["notification_type"] == "boarding"
    )
    assert student.first_name in boarding_item["message"]
    assert boarding_item["student"]["student_code"] == "STU-NOTIFY-003"
    assert boarding_item["trip_id"] == trip.id

    started = client.post(
        f"/api/trips/{trip.id}/start", headers=admin_headers
    )
    assert started.status_code == 409

    delayed = client.post(
        "/api/trips", headers=admin_headers,
        json={
            "route_id": route.id,
            "bus_id": bus.id,
            "driver_id": driver.id,
            "trip_type": "morning",
            "scheduled_start": "2030-01-02T07:00:00",
        },
    )
    assert delayed.status_code == 201, delayed.text
    delayed_id = delayed.json()["id"]
    response = client.post(f"/api/trips/{delayed_id}/delay", headers=admin_headers)
    assert response.status_code == 200, response.text

    inbox = client.get("/api/notifications", headers=headers)
    types = {item["notification_type"] for item in inbox.json()["items"]}
    assert {"boarding", "delay"} <= types


def test_notification_validation_and_driver_access(
    client, admin_headers, db_session, create_user, bearer_token
):
    lonely = create_student(db_session, "STU-NOTIFY-004")
    missing_guardian = client.post(
        "/api/notifications",
        headers=admin_headers,
        json={"student_id": lonely.id, "message": "No guardian is linked yet."},
    )
    assert missing_guardian.status_code == 422

    unknown = client.post(
        "/api/notifications",
        headers=admin_headers,
        json={"student_id": 9999, "message": "Missing student."},
    )
    assert unknown.status_code == 422

    driver_user, _ = create_driver_profile(
        db_session, create_user, username="notify-denied", code="DRV-DENIED"
    )
    driver_headers = bearer_token(driver_user, PASSWORD)
    denied = client.get("/api/notifications", headers=driver_headers)
    assert denied.status_code == 403

    create_denied = client.post(
        "/api/notifications",
        headers=driver_headers,
        json={"student_id": lonely.id, "message": "Drivers cannot send these."},
    )
    assert create_denied.status_code == 403
