"""Tests for device provisioning, heartbeats, GPS, RFID and trip control."""

from datetime import date, datetime, timedelta, timezone

import pytest

from app.core.config import get_settings
from app.models.bus import Bus
from app.models.common import (
    AssignmentStatus,
    EnrollmentStatus,
    EventType,
    TripStatus,
    TripType,
    UserRole,
    VerificationMethod,
)
from app.models.device import Device
from app.models.driver import Driver
from app.models.events import RfidCard
from app.models.route import Route, StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip as TripModel

PASSWORD = "test-password-123"


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("device-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def create_bus(db_session, registration: str) -> Bus:
    bus = Bus(registration_number=registration, capacity=40)
    db_session.add(bus)
    db_session.commit()
    db_session.refresh(bus)
    return bus


def create_route(db_session, name: str = "Device route") -> Route:
    route = Route(name=name)
    db_session.add(route)
    db_session.commit()
    db_session.refresh(route)
    return route


def create_driver(db_session, create_user, username: str = "device-driver") -> Driver:
    user = create_user(username, PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=user.id, driver_code="DRV-DEV", phone="0780001300")
    db_session.add(driver)
    db_session.commit()
    db_session.refresh(driver)
    return driver


def create_student(db_session, code: str = "STU-DEV-001") -> Student:
    student = Student(student_code=code, first_name="Aline", last_name="Uwimana")
    db_session.add(student)
    db_session.commit()
    db_session.refresh(student)
    return student


def assign_student(
    db_session,
    student: Student,
    route: Route,
    bus: Bus,
    *,
    status: AssignmentStatus = AssignmentStatus.ACTIVE,
) -> StudentTransportAssignment:
    assignment = StudentTransportAssignment(
        student_id=student.id,
        route_id=route.id,
        bus_id=bus.id,
        effective_date=date.today(),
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


def enrol(
    db_session,
    student: Student,
    uid: str,
    *,
    status: EnrollmentStatus = EnrollmentStatus.ENROLLED,
) -> RfidCard:
    card = RfidCard(student_id=student.id, uid=uid.upper(), status=status)
    db_session.add(card)
    db_session.commit()
    db_session.refresh(card)
    return card


def register_device(
    client,
    headers,
    *,
    device_id: str = "ESP32-BUS-001",
    bus_id: int | None = None,
    name: str | None = None,
):
    payload = {"device_id": device_id, "bus_id": bus_id}
    if name is not None:
        payload["name"] = name
    return client.post("/api/devices/register", headers=headers, json=payload)


def device_headers(token: str) -> dict[str, str]:
    return {"X-Device-Token": token}


def provisioned_device(client, admin_headers, db_session, bus=None, device_id="ESP32-BUS-001"):
    response = register_device(
        client, admin_headers, device_id=device_id, bus_id=bus.id if bus else None
    )
    assert response.status_code == 201, response.text
    body = response.json()
    device = db_session.get(Device, body["id"])
    return body["token"], device


def test_registration_requires_admin_or_provisioning_key(client, admin_headers):
    unauthenticated = register_device(client, {}, device_id="ESP32-NOAUTH-1")
    assert unauthenticated.status_code == 403

    first = register_device(client, admin_headers, device_id="ESP32-REG-001", name="Bus unit")
    assert first.status_code == 201, first.text
    body = first.json()
    assert body["device_id"] == "ESP32-REG-001"
    assert body["token"].startswith("smd_")
    assert "token_hash" not in body

    duplicate = register_device(client, admin_headers, device_id="ESP32-REG-001")
    assert duplicate.status_code == 409

    listing = client.get("/api/devices", headers=admin_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert "token_hash" not in listing.json()["items"][0]
    assert listing.json()["items"][0]["online"] is False


def test_provisioning_key_allows_self_registration(client, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "device_provisioning_key", "provision-secret")

    denied = register_device(
        client, {"X-Provisioning-Key": "wrong"}, device_id="ESP32-KEY-001"
    )
    assert denied.status_code == 403

    allowed = register_device(
        client, {"X-Provisioning-Key": "provision-secret"}, device_id="ESP32-KEY-001"
    )
    assert allowed.status_code == 201, allowed.text


def test_heartbeat_drives_health_and_reports_the_active_trip(
    client, admin_headers, db_session, create_user
):
    bus = create_bus(db_session, "BUS-DEV-001")
    route = create_route(db_session)
    driver = create_driver(db_session, create_user)
    trip = create_trip(db_session, route, bus, driver)
    token, device = provisioned_device(client, admin_headers, db_session, bus)

    before = client.get("/api/health").json()
    assert before["hardware_connected"] is False
    assert before["devices_online"] == 0

    heartbeat = client.post(
        "/api/devices/heartbeat",
        headers=device_headers(token),
        json={"firmware_version": "0.1.0"},
    )
    assert heartbeat.status_code == 200, heartbeat.text
    body = heartbeat.json()
    assert body["active_trip"]["id"] == trip.id
    assert body["bus_registration_number"] == "BUS-DEV-001"
    assert body["heartbeat_interval_seconds"] == 30

    after = client.get("/api/health").json()
    assert after["hardware_connected"] is True
    assert after["devices_online"] == 1

    status_response = client.get("/api/devices/status", headers=device_headers(token))
    assert status_response.status_code == 200
    assert status_response.json()["firmware_version"] == "0.1.0"
    assert status_response.json()["last_seen_at"] is not None

    # An old heartbeat stops counting as connected without any extra cleanup.
    device.last_seen_at = utc_now() - timedelta(minutes=10)
    db_session.commit()
    expired = client.get("/api/health").json()
    assert expired["hardware_connected"] is False
    assert expired["devices_online"] == 0


def test_device_gps_uses_the_token_bus_and_existing_validation(
    client, admin_headers, db_session, create_user
):
    bus = create_bus(db_session, "BUS-DEV-002")
    other_bus = create_bus(db_session, "BUS-DEV-003")
    route = create_route(db_session, "Device GPS route")
    driver = create_driver(db_session, create_user, "device-gps-driver")
    trip = create_trip(db_session, route, bus, driver)
    other_trip = create_trip(db_session, route, other_bus, driver)
    token, _ = provisioned_device(client, admin_headers, db_session, bus)

    rejected = client.post(
        "/api/devices/gps",
        json={"latitude": -1.5, "longitude": 29.6},
    )
    assert rejected.status_code == 401

    created = client.post(
        "/api/devices/gps",
        headers=device_headers(token),
        json={"latitude": -1.503, "longitude": 29.65, "accuracy": 6.5},
    )
    assert created.status_code == 201, created.text
    position = created.json()
    assert position["bus_id"] == bus.id
    assert position["trip_id"] == trip.id
    assert position["source"] == "device"
    assert position["accuracy"] == 6.5

    future = client.post(
        "/api/devices/gps",
        headers=device_headers(token),
        json={
            "latitude": -1.503,
            "longitude": 29.65,
            "recorded_at": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
        },
    )
    assert future.status_code == 422
    assert "future" in future.json()["detail"]

    wrong_trip = client.post(
        "/api/devices/gps",
        headers=device_headers(token),
        json={"latitude": -1.503, "longitude": 29.65, "trip_id": other_trip.id},
    )
    assert wrong_trip.status_code == 422

    extra_field = client.post(
        "/api/devices/gps",
        headers=device_headers(token),
        json={"latitude": -1.503, "longitude": 29.65, "source": "simulation"},
    )
    assert extra_field.status_code == 422

    history = client.get(
        f"/api/gps-positions?bus_id={bus.id}", headers=admin_headers
    )
    assert history.status_code == 200
    assert history.json()["total"] == 1
    assert history.json()["items"][0]["source"] == "device"


def test_device_without_a_bus_cannot_report(client, admin_headers, db_session):
    token, _ = provisioned_device(client, admin_headers, db_session, bus=None)

    gps = client.post(
        "/api/devices/gps",
        headers=device_headers(token),
        json={"latitude": -1.5, "longitude": 29.6},
    )
    assert gps.status_code == 409

    scan = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "A1B2C3D4"},
    )
    assert scan.status_code == 409


def test_rfid_scan_records_the_same_events_as_manual_entry(
    client, admin_headers, db_session, create_user
):
    bus = create_bus(db_session, "BUS-DEV-004")
    route = create_route(db_session, "Device RFID route")
    driver = create_driver(db_session, create_user, "device-rfid-driver")
    student = create_student(db_session)
    assign_student(db_session, student, route, bus)
    trip = create_trip(db_session, route, bus, driver)
    token, device = provisioned_device(client, admin_headers, db_session, bus)
    enrol(db_session, student, "A1B2C3D4")

    boarding = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "a1:b2:c3:d4", "event_id": "EVT-BOARD-0001"},
    )
    assert boarding.status_code == 201, boarding.text
    body = boarding.json()
    assert body["event_type"] == "boarding"
    assert body["student_id"] == student.id
    assert body["onboard_count"] == 1
    assert body["event"]["verification_method"] == "rfid"
    assert body["event"]["device_id"] == device.device_id

    # The same event id is idempotent even if Node-RED retries the POST.
    retried = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "A1B2C3D4", "event_id": "EVT-BOARD-0001"},
    )
    assert retried.status_code == 200, retried.text
    assert retried.json()["idempotent"] is True
    assert retried.json()["event"]["id"] == body["event"]["id"]

    exiting = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "A1B2C3D4", "event_id": "EVT-EXIT-0002"},
    )
    assert exiting.status_code == 201, exiting.text
    assert exiting.json()["event_type"] == "exiting"
    assert exiting.json()["onboard_count"] == 0

    completed = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "A1B2C3D4", "event_id": "EVT-EXIT-0003"},
    )
    assert completed.status_code == 409

    manifest = client.get(f"/api/trips/{trip.id}/passengers", headers=admin_headers)
    assert manifest.status_code == 200
    entry = manifest.json()["items"][0]
    assert entry["state"] == "exited"
    assert entry["boarding"]["verification_method"] == "rfid"
    assert entry["exiting"]["verification_method"] == "rfid"


def test_rfid_scan_rejects_unknown_cards_and_inactive_trips(
    client, admin_headers, db_session, create_user
):
    bus = create_bus(db_session, "BUS-DEV-005")
    route = create_route(db_session, "Device rules route")
    driver = create_driver(db_session, create_user, "device-rules-driver")
    student = create_student(db_session, "STU-DEV-002")
    assign_student(db_session, student, route, bus)
    trip = create_trip(db_session, route, bus, driver)
    token, _device = provisioned_device(client, admin_headers, db_session, bus)
    enrol(db_session, student, "AABBCCDD")

    unknown = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "00112233"},
    )
    assert unknown.status_code == 404

    trip.status = TripStatus.COMPLETED
    trip.actual_end = utc_now()
    db_session.commit()
    no_active_trip = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "AABBCCDD"},
    )
    assert no_active_trip.status_code == 409
    assert "active trip" in no_active_trip.json()["detail"].lower()


def test_rfid_scan_uses_assignment_rules(
    client, admin_headers, db_session, create_user
):
    bus = create_bus(db_session, "BUS-DEV-006")
    route = create_route(db_session, "Device assignment route")
    driver = create_driver(db_session, create_user, "device-assignment-driver")
    assigned = create_student(db_session, "STU-DEV-003")
    unassigned = create_student(db_session, "STU-DEV-004")
    assign_student(db_session, assigned, route, bus)
    create_trip(db_session, route, bus, driver)
    token, _device = provisioned_device(client, admin_headers, db_session, bus)
    enrol(db_session, assigned, "AABBCCEE")
    enrol(db_session, unassigned, "AABBCCFF")

    response = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "AABBCCFF"},
    )
    assert response.status_code == 422
    assert "active assignment" in response.json()["detail"]


def test_device_roster_and_trip_button_lifecycle(
    client, admin_headers, db_session, create_user
):
    bus = create_bus(db_session, "BUS-DEV-009")
    route = create_route(db_session, "Device trip route")
    driver = create_driver(db_session, create_user, "device-trip-driver")
    student = create_student(db_session, "STU-DEV-009")
    assign_student(db_session, student, route, bus)
    other_bus = create_bus(db_session, "BUS-DEV-010")
    other_student = create_student(db_session, "STU-DEV-010")
    assign_student(db_session, other_student, route, other_bus)
    enrol(db_session, other_student, "CAFEBABE")
    trip = create_trip(db_session, route, bus, driver, status=TripStatus.SCHEDULED)
    token, _device = provisioned_device(client, admin_headers, db_session, bus)
    enrol(db_session, student, "DEADBEEF")

    roster = client.get("/api/devices/roster", headers=device_headers(token))
    assert roster.status_code == 200, roster.text
    assert roster.json()["total"] == 1
    assert roster.json()["cards"][0]["uid"] == "DEADBEEF"

    started = client.post(
        "/api/devices/trips/start",
        headers=device_headers(token),
        json={"recorded_at": utc_now().isoformat()},
    )
    assert started.status_code == 200, started.text
    assert started.json()["started"] is True
    assert started.json()["trip"]["id"] == trip.id

    # Pressing the button again while active is idempotent.
    again = client.post("/api/devices/trips/start", headers=device_headers(token), json={})
    assert again.status_code == 200
    assert again.json()["idempotent"] is True

    boarded = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "DEADBEEF", "event_id": "EVT-TRIP-0001"},
    )
    assert boarded.status_code == 201, boarded.text
    assert boarded.json()["onboard_count"] == 1

    rejected = client.post(
        f"/api/devices/trips/{trip.id}/complete",
        headers=device_headers(token),
        json={"remaining_onboard": 1},
    )
    assert rejected.status_code == 409
    assert rejected.json()["detail"]["remaining_onboard"] == 1

    exited = client.post(
        "/api/devices/rfid-event",
        headers=device_headers(token),
        json={"rfid_uid": "DEADBEEF", "event_id": "EVT-TRIP-0002"},
    )
    assert exited.status_code == 201, exited.text

    completed = client.post(
        f"/api/devices/trips/{trip.id}/complete",
        headers=device_headers(token),
        json={"remaining_onboard": 0},
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["completed"] is True


def test_token_rotation_deactivation_and_bus_conflicts(
    client, admin_headers, db_session
):
    first_bus = create_bus(db_session, "BUS-DEV-007")
    second_bus = create_bus(db_session, "BUS-DEV-008")
    token, device = provisioned_device(
        client, admin_headers, db_session, first_bus, "ESP32-ROTATE-1"
    )

    conflict = register_device(
        client, admin_headers, device_id="ESP32-ROTATE-2", bus_id=first_bus.id
    )
    assert conflict.status_code == 409

    rotated = client.post(
        f"/api/devices/{device.device_id}/token", headers=admin_headers
    )
    assert rotated.status_code == 200
    new_token = rotated.json()["token"]
    assert new_token != token

    old = client.post(
        "/api/devices/heartbeat", headers=device_headers(token), json={}
    )
    assert old.status_code == 401
    current = client.post(
        "/api/devices/heartbeat", headers=device_headers(new_token), json={}
    )
    assert current.status_code == 200

    reassigned = client.patch(
        f"/api/devices/{device.device_id}",
        headers=admin_headers,
        json={"bus_id": second_bus.id},
    )
    assert reassigned.status_code == 200
    assert reassigned.json()["bus_id"] == second_bus.id

    disabled = client.patch(
        f"/api/devices/{device.device_id}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert disabled.status_code == 200
    assert disabled.json()["is_active"] is False
    blocked = client.post(
        "/api/devices/heartbeat", headers=device_headers(new_token), json={}
    )
    assert blocked.status_code == 401


def test_device_state_is_hashed_and_tokens_are_unique(
    client, admin_headers, db_session
):
    token, device = provisioned_device(
        client, admin_headers, db_session, None, "ESP32-HASH-1"
    )
    assert device.token_hash != token
    assert len(device.token_hash) == 64

    second = register_device(client, admin_headers, device_id="ESP32-HASH-2")
    assert second.status_code == 201
    assert second.json()["token"] != token
