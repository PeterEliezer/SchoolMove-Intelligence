"""Tests for end-of-trip inspections and passenger reconciliation."""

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
    driver = Driver(user_id=user.id, driver_code=code, phone="0780001500")
    db_session.add(driver)
    db_session.commit()
    db_session.refresh(driver)
    return user, driver


def create_guardian(db_session, create_user, username: str) -> Guardian:
    user = create_user(username, PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(
        user_id=user.id, name="Inspection Parent", phone="0788000400", email=user.email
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


def create_trip(
    db_session,
    route: Route,
    bus: Bus,
    driver: Driver,
    *,
    status: TripStatus = TripStatus.COMPLETED,
) -> TripModel:
    start = datetime.now().replace(microsecond=0)
    trip = TripModel(
        route_id=route.id,
        bus_id=bus.id,
        driver_id=driver.id,
        trip_type=TripType.AFTERNOON,
        scheduled_start=start,
        actual_start=start,
        actual_end=start if status is TripStatus.COMPLETED else None,
        status=status,
    )
    db_session.add(trip)
    db_session.commit()
    db_session.refresh(trip)
    return trip


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(
        create_user("inspection-admin", PASSWORD, UserRole.ADMIN), PASSWORD
    )


def test_end_of_trip_inspection_and_discrepancy_notification(
    client, admin_headers, db_session, create_user, bearer_token
):
    route = Route(name="Inspection Route")
    db_session.add(route)
    db_session.commit()
    db_session.refresh(route)
    bus = create_bus(db_session, "BUS-INSP-001")
    driver_user, driver = create_driver_profile(
        db_session, create_user, "inspection-driver", "DRV-INSP"
    )
    db_session.add(
        BusDriverAssignment(
            bus_id=bus.id,
            driver_id=driver.id,
            effective_date=date.today(),
            status=AssignmentStatus.ACTIVE,
        )
    )
    db_session.commit()
    guardian = create_guardian(db_session, create_user, "inspection-parent")
    student = create_student(db_session, "STU-INSP-001")
    link_and_assign(db_session, guardian, student, route, bus)
    trip = create_trip(db_session, route, bus, driver)
    driver_headers = bearer_token(driver_user, PASSWORD)
    guardian_headers = bearer_token(guardian.user, PASSWORD)

    created = client.post(
        f"/api/trips/{trip.id}/inspection",
        headers=driver_headers,
        json={
            "passenger_reconciled": True,
            "bus_physically_inspected": True,
            "discrepancy_reported": True,
            "notes": "A school bag was left on the back seat.",
        },
    )
    assert created.status_code == 201, created.text
    body = created.json()
    inspection_id = body["id"]
    assert body["trip_id"] == trip.id
    assert body["driver_id"] == driver.id
    assert body["discrepancy_reported"] is True
    assert body["trip"]["bus_registration_number"] == "BUS-INSP-001"
    assert body["driver"]["driver_code"] == "DRV-INSP"

    by_trip = client.get(
        f"/api/trips/{trip.id}/inspection", headers=driver_headers
    )
    assert by_trip.status_code == 200
    assert by_trip.json()["id"] == inspection_id

    listed = client.get("/api/inspections", headers=admin_headers)
    assert listed.status_code == 200
    assert listed.json()["total"] == 1

    discrepancies = client.get(
        "/api/inspections",
        headers=admin_headers,
        params={"discrepancy_reported": True},
    )
    assert discrepancies.status_code == 200
    assert discrepancies.json()["total"] == 1

    inbox = client.get("/api/notifications", headers=guardian_headers)
    assert inbox.status_code == 200, inbox.text
    assert inbox.json()["total"] == 1
    assert inbox.json()["items"][0]["notification_type"] == "incident"

    corrected = client.patch(
        f"/api/inspections/{inspection_id}",
        headers=admin_headers,
        json={"notes": "Bag reunited with the student.", "discrepancy_reported": False},
    )
    assert corrected.status_code == 200, corrected.text
    assert corrected.json()["notes"] == "Bag reunited with the student."
    assert corrected.json()["discrepancy_reported"] is False

    guardian_denied = client.get("/api/inspections", headers=guardian_headers)
    assert guardian_denied.status_code == 403


def test_inspection_validation_and_ownership(
    client, admin_headers, db_session, create_user, bearer_token
):
    route = Route(name="Inspection Validation Route")
    db_session.add(route)
    db_session.commit()
    db_session.refresh(route)
    bus = create_bus(db_session, "BUS-INSP-002")
    driver_user, driver = create_driver_profile(
        db_session, create_user, "inspection-owner", "DRV-OWN"
    )
    other_user, other_driver = create_driver_profile(
        db_session, create_user, "inspection-other", "DRV-OTHER"
    )
    scheduled = create_trip(
        db_session, route, bus, driver, status=TripStatus.SCHEDULED
    )
    completed = create_trip(db_session, route, bus, driver)
    other_trip = create_trip(db_session, route, bus, other_driver)
    driver_headers = bearer_token(driver_user, PASSWORD)
    other_headers = bearer_token(other_user, PASSWORD)

    not_completed = client.post(
        f"/api/trips/{scheduled.id}/inspection",
        headers=driver_headers,
        json={"passenger_reconciled": True},
    )
    assert not_completed.status_code == 409

    missing = client.get(
        f"/api/trips/{completed.id}/inspection", headers=driver_headers
    )
    assert missing.status_code == 404

    created = client.post(
        f"/api/trips/{completed.id}/inspection",
        headers=driver_headers,
        json={"passenger_reconciled": True, "bus_physically_inspected": True},
    )
    assert created.status_code == 201, created.text

    duplicate = client.post(
        f"/api/trips/{completed.id}/inspection",
        headers=driver_headers,
        json={"passenger_reconciled": True},
    )
    assert duplicate.status_code == 409

    other_denied = client.post(
        f"/api/trips/{other_trip.id}/inspection",
        headers=driver_headers,
        json={"passenger_reconciled": True},
    )
    assert other_denied.status_code == 404

    other_reads = client.get(
        f"/api/trips/{other_trip.id}/inspection", headers=other_headers
    )
    assert other_reads.status_code == 404

    null_notes = client.patch(
        f"/api/inspections/{created.json()['id']}",
        headers=admin_headers,
        json={"notes": None},
    )
    assert null_notes.status_code == 422
