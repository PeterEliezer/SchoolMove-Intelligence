"""Tests for boarding/exiting events, passenger manifests and role scoping."""

from datetime import date, datetime, timedelta

import pytest

from app.models.bus import Bus
from app.models.common import (
    AssignmentStatus,
    EnrollmentStatus,
    EventStatus,
    EventType,
    TripStatus,
    TripType,
    UserRole,
    VerificationMethod,
)
from app.models.driver import Driver
from app.models.events import FingerprintEnrollment
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip as TripModel

PASSWORD = "test-password-123"


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("boarding-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def create_route(db_session, name: str, code: str = "BOARD") -> Route:
    route = Route(name=f"{name} {code}")
    db_session.add(route)
    db_session.commit()
    db_session.refresh(route)
    return route


def create_bus(db_session, registration: str) -> Bus:
    bus = Bus(registration_number=registration, capacity=40)
    db_session.add(bus)
    db_session.commit()
    db_session.refresh(bus)
    return bus


def create_driver_profile(
    db_session, create_user, username="boarding-driver", code="DRV-BOARD"
):
    user = create_user(username, PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=user.id, driver_code=code, phone="0780001000")
    db_session.add(driver)
    db_session.commit()
    db_session.refresh(driver)
    return user, driver


def create_student(db_session, code: str, first="Aline", last="Uwimana") -> Student:
    student = Student(student_code=code, first_name=first, last_name=last)
    db_session.add(student)
    db_session.commit()
    db_session.refresh(student)
    return student


def assign_student(
    db_session,
    student: Student,
    route: Route,
    bus: Bus | None = None,
    *,
    effective_date: date | None = None,
    status: AssignmentStatus = AssignmentStatus.ACTIVE,
) -> StudentTransportAssignment:
    assignment = StudentTransportAssignment(
        student_id=student.id,
        route_id=route.id,
        bus_id=bus.id if bus is not None else None,
        effective_date=effective_date or date.today(),
        status=status,
    )
    db_session.add(assignment)
    db_session.commit()
    db_session.refresh(assignment)
    return assignment


def create_trip(
    db_session,
    route: Route,
    bus: Bus,
    driver: Driver,
    *,
    status: TripStatus = TripStatus.ACTIVE,
) -> TripModel:
    start = datetime.now().replace(microsecond=0)
    trip = TripModel(
        route_id=route.id,
        bus_id=bus.id,
        driver_id=driver.id,
        trip_type=TripType.MORNING,
        scheduled_start=start,
        actual_start=start if status is TripStatus.ACTIVE else None,
        status=status,
    )
    db_session.add(trip)
    db_session.commit()
    db_session.refresh(trip)
    return trip


def record_event(
    client,
    headers,
    trip: TripModel,
    student: Student,
    event_type: str = "boarding",
    **overrides,
):
    payload = {"student_id": student.id, "trip_id": trip.id}
    payload.update(overrides)
    return client.post(f"/api/events/{event_type}", headers=headers, json=payload)


def test_manual_manifest_boarding_exiting_and_corrections(
    client, admin_headers, db_session, create_user
):
    route = create_route(db_session, "Morning loop")
    bus = create_bus(db_session, "BUS-BOARD-001")
    other_bus = create_bus(db_session, "BUS-BOARD-002")
    _, driver = create_driver_profile(db_session, create_user)
    student = create_student(db_session, "STU-BOARD-001")
    assigned_elsewhere = create_student(db_session, "STU-BOARD-002")
    assign_student(db_session, student, route, bus)
    assign_student(db_session, assigned_elsewhere, route, other_bus)
    trip = create_trip(db_session, route, bus, driver)

    manifest = client.get(f"/api/trips/{trip.id}/passengers", headers=admin_headers)
    assert manifest.status_code == 200, manifest.text
    body = manifest.json()
    assert body["expected"] == 1
    assert body["boarded"] == 0
    assert body["exited"] == 0
    assert body["trip"]["route"]["name"] == route.name
    assert body["items"][0]["student"]["student_code"] == "STU-BOARD-001"
    assert body["items"][0]["state"] == "pending"
    assert body["items"][0]["boarding"] is None

    boarded = record_event(client, admin_headers, trip, student)
    assert boarded.status_code == 201, boarded.text
    boarded_body = boarded.json()
    boarding_id = boarded_body["id"]
    assert boarded_body["event_type"] == "boarding"
    assert boarded_body["verification_method"] == "manual"
    assert boarded_body["status"] == "recorded"
    assert boarded_body["bus_id"] == bus.id
    assert boarded_body["student"]["first_name"] == student.first_name
    assert boarded_body["trip"]["route_name"] == route.name
    assert boarded_body["trip"]["bus_registration_number"] == bus.registration_number

    boarded_manifest = client.get(f"/api/trips/{trip.id}/passengers", headers=admin_headers)
    assert boarded_manifest.json()["boarded"] == 1
    assert boarded_manifest.json()["items"][0]["state"] == "boarded"
    assert boarded_manifest.json()["items"][0]["boarding"]["id"] == boarding_id

    exited = record_event(client, admin_headers, trip, student, "exiting")
    assert exited.status_code == 201, exited.text
    exiting_id = exited.json()["id"]
    exited_manifest = client.get(f"/api/trips/{trip.id}/passengers", headers=admin_headers)
    assert exited_manifest.json()["exited"] == 1
    assert exited_manifest.json()["items"][0]["state"] == "exited"
    assert exited_manifest.json()["items"][0]["exiting"]["id"] == exiting_id

    duplicate_boarding = record_event(client, admin_headers, trip, student)
    assert duplicate_boarding.status_code == 409
    duplicate_exiting = record_event(client, admin_headers, trip, student, "exiting")
    assert duplicate_exiting.status_code == 409

    for params, expected in (
        ({"event_type": "boarding"}, [boarding_id]),
        ({"event_type": "exiting"}, [exiting_id]),
        ({"status": "recorded"}, [exiting_id, boarding_id]),
        ({"trip_id": trip.id}, [exiting_id, boarding_id]),
        ({"student_id": student.id}, [exiting_id, boarding_id]),
        ({"q": "STU-BOARD-001"}, [exiting_id, boarding_id]),
        ({"q": route.name}, [exiting_id, boarding_id]),
    ):
        response = client.get("/api/boarding-events", headers=admin_headers, params=params)
        assert response.status_code == 200, response.text
        assert [item["id"] for item in response.json()["items"]] == expected

    paged = client.get(
        "/api/boarding-events",
        headers=admin_headers,
        params={"limit": 1, "offset": 1},
    )
    assert paged.json()["total"] == 2
    assert len(paged.json()["items"]) == 1

    detail = client.get(f"/api/boarding-events/{boarding_id}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["event_type"] == "boarding"

    corrected = client.patch(
        f"/api/boarding-events/{boarding_id}",
        headers=admin_headers,
        json={"status": "corrected", "latitude": -1.5, "longitude": 29.65},
    )
    assert corrected.status_code == 200, corrected.text
    assert corrected.json()["status"] == "corrected"
    assert corrected.json()["latitude"] == -1.5

    null_status = client.patch(
        f"/api/boarding-events/{boarding_id}",
        headers=admin_headers,
        json={"status": None},
    )
    assert null_status.status_code == 422

    blocked_void = client.patch(
        f"/api/boarding-events/{boarding_id}",
        headers=admin_headers,
        json={"status": "void"},
    )
    assert blocked_void.status_code == 409

    void_exiting = client.patch(
        f"/api/boarding-events/{exiting_id}",
        headers=admin_headers,
        json={"status": "void"},
    )
    assert void_exiting.status_code == 200
    assert void_exiting.json()["status"] == "void"

    void_boarding = client.patch(
        f"/api/boarding-events/{boarding_id}",
        headers=admin_headers,
        json={"status": "void"},
    )
    assert void_boarding.status_code == 200
    assert (
        client.get(f"/api/trips/{trip.id}/passengers", headers=admin_headers)
        .json()["items"][0]["state"]
        == "pending"
    )

    unknown = client.patch(
        "/api/boarding-events/999999",
        headers=admin_headers,
        json={"status": "corrected"},
    )
    assert unknown.status_code == 404


def test_event_requires_active_trip_valid_assignment_and_ordered_events(
    client, admin_headers, db_session, create_user
):
    route = create_route(db_session, "Validation loop")
    other_bus = create_bus(db_session, "BUS-BOARD-VALIDATE-2")
    bus = create_bus(db_session, "BUS-BOARD-VALIDATE")
    _, driver = create_driver_profile(db_session, create_user)
    student = create_student(db_session, "STU-BOARD-VALIDATE")
    unassigned = create_student(db_session, "STU-BOARD-UNASSIGNED")
    assign_student(db_session, student, route, bus)

    scheduled = create_trip(db_session, route, bus, driver, status=TripStatus.SCHEDULED)
    assert record_event(client, admin_headers, scheduled, student).status_code == 409

    trip = create_trip(db_session, route, bus, driver)
    missing_student = record_event(
        client, admin_headers, trip, student, student_id=999999
    )
    assert missing_student.status_code == 422
    not_assigned = record_event(client, admin_headers, trip, unassigned)
    assert not_assigned.status_code == 422
    assert (
        record_event(
            client,
            admin_headers,
            trip,
            student,
            latitude=91,
        ).status_code
        == 422
    )
    assert (
        record_event(
            client, admin_headers, trip, student, raw_image="base64"
        ).status_code
        == 422
    )
    assert record_event(client, admin_headers, trip, student, "exiting").status_code == 409

    assert record_event(client, admin_headers, trip, student).status_code == 201
    assert record_event(client, admin_headers, trip, student, "exiting").status_code == 201

    other_bus_student = create_student(db_session, "STU-BOARD-OTHER-BUS")
    assign_student(db_session, other_bus_student, route, other_bus)
    assert record_event(client, admin_headers, trip, other_bus_student).status_code == 422

    other_route = create_route(db_session, "Other validation loop", "OTHER")
    other_route_student = create_student(db_session, "STU-BOARD-OTHER-ROUTE")
    assign_student(db_session, other_route_student, other_route, bus)
    assert record_event(client, admin_headers, trip, other_route_student).status_code == 422


def test_fingerprint_verification_requires_an_enrolled_template(
    client, admin_headers, db_session, create_user
):
    route = create_route(db_session, "Fingerprint loop")
    bus = create_bus(db_session, "BUS-BOARD-FP")
    _, driver = create_driver_profile(db_session, create_user)
    enrolled_student = create_student(db_session, "STU-BOARD-FP-1")
    disabled_student = create_student(db_session, "STU-BOARD-FP-2")
    manual_student = create_student(db_session, "STU-BOARD-FP-3")
    for student in (enrolled_student, disabled_student, manual_student):
        assign_student(db_session, student, route, bus)
    db_session.add_all(
        [
            FingerprintEnrollment(
                student_id=enrolled_student.id,
                sensor_template_id="TPL-BOARD-1",
                sensor_device_id="DEV-BOARD-01",
                status=EnrollmentStatus.ENROLLED,
            ),
            FingerprintEnrollment(
                student_id=disabled_student.id,
                sensor_template_id="TPL-BOARD-2",
                sensor_device_id="DEV-BOARD-02",
                status=EnrollmentStatus.DISABLED,
            ),
        ]
    )
    db_session.commit()
    trip = create_trip(db_session, route, bus, driver)

    fingerprint = record_event(
        client,
        admin_headers,
        trip,
        enrolled_student,
        verification_method=VerificationMethod.FINGERPRINT.value,
    )
    assert fingerprint.status_code == 201, fingerprint.text
    assert fingerprint.json()["verification_method"] == "fingerprint"
    assert fingerprint.json()["device_id"] == "DEV-BOARD-01"

    wrong_device = record_event(
        client,
        admin_headers,
        trip,
        enrolled_student,
        "exiting",
        verification_method=VerificationMethod.FINGERPRINT.value,
        device_id="DEV-UNKNOWN",
    )
    assert wrong_device.status_code == 422

    no_enrollment = record_event(
        client,
        admin_headers,
        trip,
        manual_student,
        verification_method=VerificationMethod.FINGERPRINT.value,
    )
    assert no_enrollment.status_code == 422

    disabled_enrollment = record_event(
        client,
        admin_headers,
        trip,
        disabled_student,
        verification_method=VerificationMethod.FINGERPRINT.value,
        device_id="DEV-BOARD-02",
    )
    assert disabled_enrollment.status_code == 422

    manual = record_event(client, admin_headers, trip, manual_student)
    assert manual.status_code == 201
    assert manual.json()["verification_method"] == "manual"
    assert manual.json()["device_id"] is None

    changed_method = client.patch(
        f"/api/boarding-events/{fingerprint.json()['id']}",
        headers=admin_headers,
        json={"verification_method": "manual"},
    )
    assert changed_method.status_code == 200
    assert changed_method.json()["verification_method"] == "manual"
    assert changed_method.json()["device_id"] == "DEV-BOARD-01"

    null_method = client.patch(
        f"/api/boarding-events/{fingerprint.json()['id']}",
        headers=admin_headers,
        json={"verification_method": None},
    )
    assert null_method.status_code == 422


def test_role_scoping_for_events_and_manifest(
    client, create_user, bearer_token, admin_headers, db_session
):
    own_user, own_driver = create_driver_profile(
        db_session, create_user, "boarding-own-driver", "DRV-BOARD-OWN"
    )
    other_user, other_driver = create_driver_profile(
        db_session, create_user, "boarding-other-driver", "DRV-BOARD-OTHER"
    )
    own_route = create_route(db_session, "Driver own loop", "OWN")
    other_route = create_route(db_session, "Driver other loop", "OTHER")
    own_bus = create_bus(db_session, "BUS-BOARD-OWN")
    other_bus = create_bus(db_session, "BUS-BOARD-OTHER")
    own_student = create_student(db_session, "STU-BOARD-OWN")
    other_student = create_student(db_session, "STU-BOARD-OTHER")
    assign_student(db_session, own_student, own_route, own_bus)
    assign_student(db_session, other_student, other_route, other_bus)
    own_trip = create_trip(db_session, own_route, own_bus, own_driver)
    other_trip = create_trip(db_session, other_route, other_bus, other_driver)
    own_event = record_event(client, admin_headers, own_trip, own_student).json()
    other_event = record_event(client, admin_headers, other_trip, other_student).json()

    own_headers = bearer_token(own_user, PASSWORD)
    listing = client.get("/api/boarding-events", headers=own_headers)
    assert [item["id"] for item in listing.json()["items"]] == [own_event["id"]]
    assert client.get(f"/api/boarding-events/{other_event['id']}", headers=own_headers).status_code == 404
    own_exiting = record_event(client, own_headers, own_trip, own_student, "exiting")
    assert own_exiting.status_code == 201
    assert record_event(client, own_headers, other_trip, other_student).status_code == 404
    assert (
        client.patch(
            f"/api/boarding-events/{other_event['id']}",
            headers=own_headers,
            json={"status": "corrected"},
        ).status_code
        == 404
    )
    assert client.get(f"/api/trips/{own_trip.id}/passengers", headers=own_headers).status_code == 200
    assert client.get(f"/api/trips/{other_trip.id}/passengers", headers=own_headers).status_code == 404

    parent = create_user("boarding-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="Boarding Parent", phone="0780001100", user_id=parent.id)
    db_session.add(guardian)
    db_session.commit()
    db_session.add(
        StudentGuardian(
            student_id=own_student.id, guardian_id=guardian.id, is_primary=True
        )
    )
    db_session.commit()
    guardian_headers = bearer_token(parent, PASSWORD)

    guardian_listing = client.get("/api/boarding-events", headers=guardian_headers)
    assert [item["id"] for item in guardian_listing.json()["items"]] == [
        own_exiting.json()["id"],
        own_event["id"],
    ]
    assert (
        client.get(f"/api/boarding-events/{other_event['id']}", headers=guardian_headers).status_code
        == 404
    )
    assert (
        client.get(f"/api/trips/{own_trip.id}/passengers", headers=guardian_headers).status_code
        == 200
    )
    assert (
        record_event(client, guardian_headers, own_trip, own_student).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/boarding-events/{own_event['id']}",
            headers=guardian_headers,
            json={"status": "corrected"},
        ).status_code
        == 403
    )

    admin_listing = client.get("/api/boarding-events", headers=admin_headers)
    assert admin_listing.json()["total"] == 3

    assert client.get("/api/boarding-events").status_code == 401
    assert client.post("/api/events/boarding", json={"student_id": 1, "trip_id": 1}).status_code == 401
    assert client.get(f"/api/trips/{own_trip.id}/passengers").status_code == 401
    assert other_user.id != own_user.id


def test_manifest_filters_bus_future_and_duplicate_assignments(
    client, admin_headers, db_session, create_user
):
    route = create_route(db_session, "Manifest loop")
    other_route = create_route(db_session, "Manifest other loop", "OTHER")
    bus = create_bus(db_session, "BUS-BOARD-MANIFEST")
    other_bus = create_bus(db_session, "BUS-BOARD-MANIFEST-2")
    _, driver = create_driver_profile(db_session, create_user)
    trip = create_trip(db_session, route, bus, driver)

    bus_student = create_student(db_session, "STU-MANIFEST-BUS")
    flex_student = create_student(db_session, "STU-MANIFEST-FLEX")
    other_bus_student = create_student(db_session, "STU-MANIFEST-OTHER")
    other_route_student = create_student(db_session, "STU-MANIFEST-ROUTE")
    future_student = create_student(db_session, "STU-MANIFEST-FUTURE")

    assign_student(db_session, bus_student, route, bus)
    assign_student(db_session, flex_student, route, None)
    assign_student(db_session, other_bus_student, route, other_bus)
    assign_student(db_session, other_route_student, other_route, bus)
    assign_student(
        db_session,
        future_student,
        route,
        bus,
        effective_date=date.today() + timedelta(days=1),
    )
    # Duplicate active rows for the same student should collapse to one entry.
    assign_student(
        db_session,
        bus_student,
        route,
        bus,
        effective_date=date.today() - timedelta(days=1),
    )

    body = client.get(f"/api/trips/{trip.id}/passengers", headers=admin_headers).json()
    assert body["expected"] == 2
    assert [item["student"]["student_code"] for item in body["items"]] == [
        "STU-MANIFEST-BUS",
        "STU-MANIFEST-FLEX",
    ]
    assert body["items"][0]["assignment_id"] != body["items"][1]["assignment_id"]
    assert body["items"][0]["state"] == "pending"

    # A void event is excluded from the manifest state and counts.
    event = record_event(client, admin_headers, trip, bus_student).json()
    client.patch(
        f"/api/boarding-events/{event['id']}",
        headers=admin_headers,
        json={"status": "void"},
    )
    body = client.get(f"/api/trips/{trip.id}/passengers", headers=admin_headers).json()
    assert body["boarded"] == 0
    assert body["items"][0]["boarding"] is None

    assert (
        client.get("/api/boarding-events", headers=admin_headers, params={"event_type": "invalid"}).status_code
        == 422
    )
    assert (
        client.get("/api/boarding-events", headers=admin_headers, params={"status": "invalid"}).status_code
        == 422
    )
    assert db_session.get(Student, bus_student.id) is not None
    assert EventStatus.RECORDED.value == "recorded"
    assert EventType.BOARDING.value == "boarding"
