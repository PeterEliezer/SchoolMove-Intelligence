"""Tests for incident reporting, triage and role scoping."""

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
    db_session, create_user, username: str, code: str
):
    user = create_user(username, PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=user.id, driver_code=code, phone="0780001400")
    db_session.add(driver)
    db_session.commit()
    db_session.refresh(driver)
    return user, driver


def assign_driver(db_session, bus: Bus, driver: Driver) -> None:
    db_session.add(
        BusDriverAssignment(
            bus_id=bus.id,
            driver_id=driver.id,
            effective_date=date.today(),
            status=AssignmentStatus.ACTIVE,
        )
    )
    db_session.commit()


def create_guardian(
    db_session, create_user, username: str, name: str = "Incident Parent"
) -> Guardian:
    user = create_user(username, PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(
        user_id=user.id, name=name, phone="0788000300", email=user.email
    )
    db_session.add(guardian)
    db_session.commit()
    db_session.refresh(guardian)
    return guardian


def create_student(db_session, code: str) -> Student:
    student = Student(student_code=code, first_name="Eric", last_name="Niyonzima")
    db_session.add(student)
    db_session.commit()
    db_session.refresh(student)
    return student


def link_and_assign(
    db_session, guardian: Guardian, student: Student, route: Route, bus: Bus
) -> None:
    db_session.add(
        StudentGuardian(
            guardian_id=guardian.id, student_id=student.id, is_primary=True
        )
    )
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
        create_user("incident-admin", PASSWORD, UserRole.ADMIN), PASSWORD
    )


def test_incident_reporting_triage_and_notifications(
    client, admin_headers, db_session, create_user, bearer_token
):
    route = Route(name="Incident Route")
    db_session.add(route)
    db_session.commit()
    db_session.refresh(route)
    bus = create_bus(db_session, "BUS-INC-001")
    driver_user, driver = create_driver_profile(
        db_session, create_user, "incident-driver", "DRV-INC"
    )
    assign_driver(db_session, bus, driver)
    guardian = create_guardian(db_session, create_user, "incident-parent")
    student = create_student(db_session, "STU-INC-001")
    link_and_assign(db_session, guardian, student, route, bus)
    trip = create_trip(db_session, route, bus, driver)
    driver_headers = bearer_token(driver_user, PASSWORD)
    guardian_headers = bearer_token(guardian.user, PASSWORD)

    reported = client.post(
        "/api/incidents",
        headers=driver_headers,
        json={
            "trip_id": trip.id,
            "incident_type": "vehicle_breakdown",
            "description": "The bus lost hydraulic pressure near the school gate.",
            "latitude": -1.5,
            "longitude": 29.6,
        },
    )
    assert reported.status_code == 201, reported.text
    body = reported.json()
    incident_id = body["id"]
    assert body["status"] == "open"
    assert body["driver_id"] == driver.id
    assert body["bus_id"] == bus.id
    assert body["trip"]["route_name"] == route.name
    assert body["trip"]["bus_registration_number"] == "BUS-INC-001"

    guardian_view = client.get("/api/incidents", headers=guardian_headers)
    assert guardian_view.status_code == 200, guardian_view.text
    assert guardian_view.json()["total"] == 1
    assert guardian_view.json()["items"][0]["id"] == incident_id

    inbox = client.get("/api/notifications", headers=guardian_headers)
    assert inbox.status_code == 200, inbox.text
    assert inbox.json()["total"] == 1
    assert inbox.json()["items"][0]["notification_type"] == "incident"

    filtered = client.get(
        "/api/incidents",
        headers=admin_headers,
        params={"status": "open", "incident_type": "vehicle_breakdown", "q": "hydraulic"},
    )
    assert filtered.status_code == 200
    assert filtered.json()["total"] == 1

    triaged = client.patch(
        f"/api/incidents/{incident_id}",
        headers=admin_headers,
        json={"status": "investigating", "description": "Mechanic dispatched to the route."},
    )
    assert triaged.status_code == 200, triaged.text
    assert triaged.json()["status"] == "investigating"

    driver_triage = client.patch(
        f"/api/incidents/{incident_id}",
        headers=driver_headers,
        json={"status": "closed"},
    )
    assert driver_triage.status_code == 403

    guardian_report = client.post(
        "/api/incidents",
        headers=guardian_headers,
        json={"incident_type": "other", "description": "The bus was late this morning."},
    )
    assert guardian_report.status_code == 403


def test_driver_cannot_report_another_drivers_bus(
    client, admin_headers, db_session, create_user, bearer_token
):
    route = Route(name="Scoped Route")
    db_session.add(route)
    db_session.commit()
    db_session.refresh(route)
    bus_one = create_bus(db_session, "BUS-INC-002")
    bus_two = create_bus(db_session, "BUS-INC-003")
    driver_user, driver = create_driver_profile(
        db_session, create_user, "incident-owner", "DRV-OWN"
    )
    _, other_driver = create_driver_profile(
        db_session, create_user, "incident-other", "DRV-OTHER"
    )
    assign_driver(db_session, bus_one, driver)
    trip = create_trip(db_session, route, bus_two, other_driver)
    driver_headers = bearer_token(driver_user, PASSWORD)

    other_trip = client.post(
        "/api/incidents",
        headers=driver_headers,
        json={
            "trip_id": trip.id,
            "incident_type": "delayed_trip",
            "description": "Attempting to report on someone else's trip.",
        },
    )
    assert other_trip.status_code == 403

    other_bus = client.post(
        "/api/incidents",
        headers=driver_headers,
        json={
            "bus_id": bus_two.id,
            "incident_type": "other",
            "description": "Attempting to report an unassigned bus.",
        },
    )
    assert other_bus.status_code == 403

    own = client.post(
        "/api/incidents",
        headers=driver_headers,
        json={
            "bus_id": bus_one.id,
            "incident_type": "hardware_failure",
            "description": "The fingerprint reader is unresponsive.",
        },
    )
    assert own.status_code == 201, own.text
    assert own.json()["driver_id"] == driver.id
    assert own.json()["trip_id"] is None

    visible = client.get("/api/incidents", headers=driver_headers)
    assert visible.status_code == 200
    assert visible.json()["total"] == 1


def test_incident_validation_rules(
    client, admin_headers, db_session, create_user, bearer_token
):
    route = Route(name="Validation Route")
    db_session.add(route)
    db_session.commit()
    db_session.refresh(route)
    bus_one = create_bus(db_session, "BUS-INC-004")
    bus_two = create_bus(db_session, "BUS-INC-005")
    _, driver = create_driver_profile(
        db_session, create_user, "incident-validation", "DRV-VAL"
    )
    trip = create_trip(db_session, route, bus_one, driver)

    missing_description = client.post(
        "/api/incidents",
        headers=admin_headers,
        json={"incident_type": "other", "description": "no"},
    )
    assert missing_description.status_code == 422

    bad_trip = client.post(
        "/api/incidents",
        headers=admin_headers,
        json={
            "trip_id": 9999,
            "incident_type": "other",
            "description": "Unknown trip reference.",
        },
    )
    assert bad_trip.status_code == 422

    wrong_bus = client.post(
        "/api/incidents",
        headers=admin_headers,
        json={
            "trip_id": trip.id,
            "bus_id": bus_two.id,
            "incident_type": "other",
            "description": "The bus does not belong to this trip.",
        },
    )
    assert wrong_bus.status_code == 422

    created = client.post(
        "/api/incidents",
        headers=admin_headers,
        json={
            "bus_id": bus_two.id,
            "incident_type": "other",
            "description": "Administrator reported a standalone bus concern.",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["driver_id"] is None

    null_update = client.patch(
        f"/api/incidents/{created.json()['id']}",
        headers=admin_headers,
        json={"status": None},
    )
    assert null_update.status_code == 422

    missing = client.get("/api/incidents/9999", headers=admin_headers)
    assert missing.status_code == 404
