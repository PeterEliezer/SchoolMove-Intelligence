"""Tests for operational reports and role-scoped history (Phase 13)."""

from datetime import date, datetime, timedelta

import pytest

from app.models.bus import Bus
from app.models.common import (
    AssignmentStatus,
    EventStatus,
    EventType,
    IncidentStatus,
    IncidentType,
    TripStatus,
    TripType,
    UserRole,
)
from app.models.driver import Driver
from app.models.events import BoardingEvent
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, StudentTransportAssignment
from app.models.safety import BusInspection, Incident
from app.models.student import Student
from app.models.trip import Trip as TripModel

PASSWORD = "test-password-123"


def create_driver(db_session, create_user, username: str, code: str):
    user = create_user(username, PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=user.id, driver_code=code, phone="0780001600")
    db_session.add(driver)
    db_session.commit()
    db_session.refresh(driver)
    return user, driver


def create_guardian(db_session, create_user, username: str) -> Guardian:
    user = create_user(username, PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(
        user_id=user.id, name="Report Parent", phone="0788000500", email=user.email
    )
    db_session.add(guardian)
    db_session.commit()
    db_session.refresh(guardian)
    return guardian


def create_student(db_session, code: str, first_name: str, last_name: str) -> Student:
    student = Student(
        student_code=code, first_name=first_name, last_name=last_name, class_name="P5"
    )
    db_session.add(student)
    db_session.commit()
    db_session.refresh(student)
    return student


def create_trip(
    db_session,
    route: Route,
    bus: Bus,
    driver: Driver,
    *,
    status: TripStatus,
    scheduled_start: datetime,
) -> TripModel:
    trip = TripModel(
        route_id=route.id,
        bus_id=bus.id,
        driver_id=driver.id,
        trip_type=TripType.MORNING,
        scheduled_start=scheduled_start,
        actual_start=scheduled_start,
        actual_end=(
            scheduled_start + timedelta(minutes=30)
            if status is TripStatus.COMPLETED
            else None
        ),
        status=status,
    )
    db_session.add(trip)
    db_session.commit()
    db_session.refresh(trip)
    return trip


@pytest.fixture()
def report_world(db_session, create_user):
    route = Route(name="Report Route")
    bus = Bus(registration_number="BUS-REP-001", capacity=40)
    db_session.add_all([route, bus])
    db_session.commit()
    db_session.refresh(route)
    db_session.refresh(bus)

    driver_user, driver = create_driver(
        db_session, create_user, "report-driver", "DRV-REP"
    )
    _, other_driver = create_driver(
        db_session, create_user, "report-other-driver", "DRV-OTHER"
    )
    guardian = create_guardian(db_session, create_user, "report-parent")
    first = create_student(db_session, "REP-001", "Aline", "Uwimana")
    second = create_student(db_session, "REP-002", "Eric", "Mugisha")

    for student in (first, second):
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
                effective_date=date.today() - timedelta(days=10),
                status=AssignmentStatus.ACTIVE,
            )
        )
    db_session.commit()

    today = date.today()
    completed_start = datetime.combine(today, datetime.min.time()).replace(hour=7)
    active_start = completed_start.replace(hour=16)
    completed = create_trip(
        db_session,
        route,
        bus,
        driver,
        status=TripStatus.COMPLETED,
        scheduled_start=completed_start,
    )
    active = create_trip(
        db_session,
        route,
        bus,
        driver,
        status=TripStatus.ACTIVE,
        scheduled_start=active_start,
    )

    for event_type in (EventType.BOARDING, EventType.EXITING):
        db_session.add(
            BoardingEvent(
                student_id=first.id,
                trip_id=completed.id,
                bus_id=bus.id,
                event_type=event_type,
                event_timestamp=completed_start + timedelta(minutes=5),
                status=EventStatus.RECORDED,
            )
        )
    db_session.add(
        BusInspection(
            trip_id=completed.id,
            driver_id=driver.id,
            passenger_reconciled=True,
            bus_physically_inspected=True,
            discrepancy_reported=False,
            notes="All clear.",
            completed_at=completed_start + timedelta(minutes=40),
        )
    )
    db_session.add(
        Incident(
            trip_id=completed.id,
            bus_id=bus.id,
            driver_id=driver.id,
            incident_type=IncidentType.DELAYED_TRIP,
            description="Roadworks delayed the morning loop by ten minutes.",
            status=IncidentStatus.RESOLVED,
            reported_at=completed_start + timedelta(minutes=15),
        )
    )
    db_session.commit()

    return {
        "route": route,
        "bus": bus,
        "driver": driver,
        "driver_user": driver_user,
        "other_driver": other_driver,
        "guardian": guardian,
        "first": first,
        "second": second,
        "completed": completed,
        "active": active,
    }


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(
        create_user("report-admin", PASSWORD, UserRole.ADMIN), PASSWORD
    )


@pytest.fixture()
def driver_headers(create_user, bearer_token):
    return bearer_token(
        create_user("report-login-driver", PASSWORD, UserRole.DRIVER), PASSWORD
    )


def test_overview_summarises_school_activity(client, admin_headers, report_world):
    response = client.get(
        "/api/reports/overview", headers=admin_headers
    )
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["totals"]["students"] == 2
    assert body["totals"]["guardians"] == 1
    assert body["totals"]["buses"] == 1
    assert body["totals"]["drivers"] == 2
    assert body["totals"]["routes"] == 1
    assert body["totals"]["trips"] == 2
    assert body["totals"]["incidents"] == 1
    assert body["totals"]["inspections"] == 1
    assert body["trips_by_status"]["completed"] == 1
    assert body["trips_by_status"]["active"] == 1
    assert body["incidents_by_type"]["delayed_trip"] == 1
    assert body["incidents_by_status"]["resolved"] == 1
    assert body["attendance"]["boarding_events"] == 1
    assert body["attendance"]["exiting_events"] == 1
    assert body["attendance"]["completed_trips"] == 1
    assert body["attendance"]["trips_with_inspection"] == 1
    assert body["attendance"]["trips_missing_inspection"] == 0
    assert body["attendance"]["inspections_with_discrepancy"] == 0

    empty = client.get(
        "/api/reports/overview?since=2099-01-01", headers=admin_headers
    )
    assert empty.status_code == 200, empty.text
    assert empty.json()["totals"]["trips"] == 0
    assert empty.json()["attendance"]["boarding_events"] == 0

    invalid = client.get(
        "/api/reports/overview?since=2026-12-07&until=2026-12-01",
        headers=admin_headers,
    )
    assert invalid.status_code == 422


def test_overview_rejects_non_admins(client, report_world, driver_headers):
    assert client.get("/api/reports/overview").status_code == 401
    assert (
        client.get("/api/reports/overview", headers=driver_headers).status_code
        == 403
    )

    response = client.post(
        "/api/auth/login",
        json={"username": "report-parent", "password": PASSWORD},
    )
    guardian_headers = {
        "Authorization": f"Bearer {response.json()['access_token']}"
    }
    assert (
        client.get("/api/reports/overview", headers=guardian_headers).status_code
        == 403
    )


def test_trip_history_is_role_scoped(client, admin_headers, report_world):
    admin = client.get("/api/reports/trips", headers=admin_headers)
    assert admin.status_code == 200, admin.text
    body = admin.json()
    assert body["total"] == 2
    completed = next(item for item in body["items"] if item["id"] == report_world["completed"].id)
    assert completed["route_name"] == "Report Route"
    assert completed["bus_registration_number"] == "BUS-REP-001"
    assert completed["expected_passengers"] == 2
    assert completed["boarded"] == 1
    assert completed["exited"] == 1
    assert completed["inspection_completed"] is True
    assert completed["inspection_discrepancy"] is False

    response = client.post(
        "/api/auth/login",
        json={"username": "report-driver", "password": PASSWORD},
    )
    own_headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    own = client.get("/api/reports/trips", headers=own_headers)
    assert own.status_code == 200
    assert own.json()["total"] == 2

    response = client.post(
        "/api/auth/login",
        json={"username": "report-other-driver", "password": PASSWORD},
    )
    other_headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    other = client.get("/api/reports/trips", headers=other_headers)
    assert other.status_code == 200
    assert other.json()["total"] == 0

    response = client.post(
        "/api/auth/login",
        json={"username": "report-parent", "password": PASSWORD},
    )
    guardian_headers = {
        "Authorization": f"Bearer {response.json()['access_token']}"
    }
    guardian = client.get("/api/reports/trips", headers=guardian_headers)
    assert guardian.status_code == 200
    assert guardian.json()["total"] == 2


def test_attendance_report_groups_by_student(
    client, admin_headers, report_world
):
    response = client.get("/api/reports/attendance", headers=admin_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] == 1
    item = body["items"][0]
    assert item["student"]["student_code"] == "REP-001"
    assert item["trips"] == 1
    assert item["boarding_events"] == 1
    assert item["exiting_events"] == 1
    assert item["last_event_at"] is not None


def test_incident_report_breakdown(client, admin_headers, report_world, driver_headers):
    response = client.get("/api/reports/incidents", headers=admin_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] == 1
    assert body["resolved"] == 1
    assert body["by_type"]["delayed_trip"] == 1
    assert body["by_status"]["resolved"] == 1
    assert client.get("/api/reports/incidents", headers=driver_headers).status_code == 403


def test_children_report_is_guardian_scoped(
    client, report_world, driver_headers
):
    response = client.post(
        "/api/auth/login",
        json={"username": "report-parent", "password": PASSWORD},
    )
    guardian_headers = {
        "Authorization": f"Bearer {response.json()['access_token']}"
    }
    report = client.get("/api/reports/children", headers=guardian_headers)
    assert report.status_code == 200, report.text
    body = report.json()
    assert len(body["children"]) == 2
    first = next(
        child
        for child in body["children"]
        if child["student"]["student_code"] == "REP-001"
    )
    assert first["trips"] == 2
    completed = next(
        item
        for item in first["items"]
        if item["trip_id"] == report_world["completed"].id
    )
    assert completed["state"] == "exited"
    assert completed["boarded_at"] is not None
    assert completed["exited_at"] is not None
    second = next(
        child
        for child in body["children"]
        if child["student"]["student_code"] == "REP-002"
    )
    assert all(item["state"] == "pending" for item in second["items"])

    assert client.get("/api/reports/children", headers=driver_headers).status_code == 403
