"""Tests for bus fleet management and role-scoped reads."""

from datetime import date, datetime, timedelta

import pytest

from app.models.bus import BusDriverAssignment
from app.models.common import AssignmentStatus, TripStatus, UserRole
from app.models.driver import Driver
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip
from app.models.user import User

PASSWORD = "test-password-123"


def bus_payload(registration: str = "BUS-001", **overrides):
    payload = {
        "registration_number": registration,
        "name": "Blue bus",
        "capacity": 40,
        "device_id": f"DEV-{registration}",
    }
    payload.update(overrides)
    return payload


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("fleet-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def create_bus(client, headers, registration="BUS-001", **overrides):
    response = client.post(
        "/api/buses", headers=headers, json=bus_payload(registration, **overrides)
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_create_list_and_read_buses(client, admin_headers):
    created = create_bus(client, admin_headers)

    assert created["registration_number"] == "BUS-001"
    assert created["capacity"] == 40
    assert created["status"] == "active"
    assert created["drivers"] == []

    listing = client.get("/api/buses", headers=admin_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == created["id"]

    detail = client.get(f"/api/buses/{created['id']}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["name"] == "Blue bus"


def test_bus_identifiers_are_unique_and_capacity_is_validated(client, admin_headers):
    create_bus(client, admin_headers)

    duplicate = client.post(
        "/api/buses", headers=admin_headers, json=bus_payload("bus-001", device_id="ESP32-002")
    )
    assert duplicate.status_code == 409

    device_clash = client.post(
        "/api/buses", headers=admin_headers, json=bus_payload("BUS-002", device_id="dev-bus-001")
    )
    assert device_clash.status_code == 409

    invalid = client.post(
        "/api/buses", headers=admin_headers, json=bus_payload("BUS-003", capacity=0)
    )
    assert invalid.status_code == 422


def test_update_search_status_filter_and_pagination(client, admin_headers):
    first = create_bus(client, admin_headers)
    second = create_bus(client, admin_headers, "BUS-002", name="Red bus", status="maintenance")

    updated = client.patch(
        f"/api/buses/{first['id']}",
        headers=admin_headers,
        json={"capacity": 52, "status": "inactive"},
    )
    assert updated.status_code == 200
    assert updated.json()["capacity"] == 52

    search = client.get("/api/buses", headers=admin_headers, params={"q": "RED"})
    assert [item["id"] for item in search.json()["items"]] == [second["id"]]

    filtered = client.get("/api/buses", headers=admin_headers, params={"status": "inactive"})
    assert [item["id"] for item in filtered.json()["items"]] == [first["id"]]

    paged = client.get(
        "/api/buses", headers=admin_headers, params={"limit": 1, "offset": 1}
    )
    assert paged.json()["total"] == 2
    assert len(paged.json()["items"]) == 1


def test_driver_sees_only_assigned_buses(client, create_user, bearer_token, db_session):
    driver_user = create_user("fleet-driver", PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=driver_user.id, driver_code="DRV-100", phone="0780000100")
    db_session.add(driver)
    db_session.commit()

    admin = bearer_token(create_user("fleet-scope-admin", PASSWORD, UserRole.ADMIN), PASSWORD)
    mine = create_bus(client, admin, "BUS-100")
    other = create_bus(client, admin, "BUS-101")

    db_session.add(
        BusDriverAssignment(
            bus_id=mine["id"],
            driver_id=driver.id,
            effective_date=date.today(),
            status=AssignmentStatus.ACTIVE,
        )
    )
    db_session.commit()

    headers = bearer_token(driver_user, PASSWORD)
    listing = client.get("/api/buses", headers=headers)
    assert [item["id"] for item in listing.json()["items"]] == [mine["id"]]
    assert client.get(f"/api/buses/{mine['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/buses/{other['id']}", headers=headers).status_code == 404


def test_guardian_sees_only_buses_used_by_their_children(
    client, create_user, bearer_token, db_session
):
    parent_user = create_user("fleet-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="Parent Fleet", phone="0780000200", user_id=parent_user.id)
    student = Student(student_code="STU-FLEET", first_name="Aline", last_name="Uwimana")
    route = Route(name="Fleet test route")
    db_session.add_all([guardian, student, route])
    db_session.commit()

    admin = bearer_token(create_user("fleet-parent-admin", PASSWORD, UserRole.ADMIN), PASSWORD)
    mine = create_bus(client, admin, "BUS-200")
    other = create_bus(client, admin, "BUS-201")

    db_session.add_all(
        [
            StudentGuardian(student_id=student.id, guardian_id=guardian.id, is_primary=True),
            StudentTransportAssignment(
                student_id=student.id,
                route_id=route.id,
                bus_id=mine["id"],
                effective_date=date.today(),
                status=AssignmentStatus.ACTIVE,
            ),
        ]
    )
    db_session.commit()

    headers = bearer_token(parent_user, PASSWORD)
    listing = client.get("/api/buses", headers=headers)
    assert [item["id"] for item in listing.json()["items"]] == [mine["id"]]
    assert client.get(f"/api/buses/{other['id']}", headers=headers).status_code == 404
    assert client.get(f"/api/buses/{mine['id']}/drivers", headers=headers).status_code == 403


def test_driver_assignment_lifecycle(client, admin_headers, db_session):
    bus = create_bus(client, admin_headers)
    driver_user = User(
        username="assign-driver",
        email="assign-driver@example.test",
        password_hash="unused",
        role=UserRole.DRIVER,
    )
    db_session.add(driver_user)
    db_session.commit()
    driver = Driver(user_id=driver_user.id, driver_code="DRV-200", phone="0780000300")
    db_session.add(driver)
    db_session.commit()

    link = client.post(
        f"/api/buses/{bus['id']}/drivers",
        headers=admin_headers,
        json={"driver_id": driver.id, "effective_date": date.today().isoformat()},
    )
    assert link.status_code == 201, link.text
    assert link.json()["name"] == "assign-driver"

    duplicate = client.post(
        f"/api/buses/{bus['id']}/drivers",
        headers=admin_headers,
        json={"driver_id": driver.id, "effective_date": date.today().isoformat()},
    )
    assert duplicate.status_code == 409

    assigned = client.get(f"/api/buses/{bus['id']}/drivers", headers=admin_headers)
    assert [item["id"] for item in assigned.json()] == [driver.id]

    detail = client.get(f"/api/buses/{bus['id']}", headers=admin_headers)
    assert detail.json()["drivers"][0]["driver_code"] == "DRV-200"

    removed = client.delete(
        f"/api/buses/{bus['id']}/drivers/{driver.id}", headers=admin_headers
    )
    assert removed.status_code == 204
    assert client.get(f"/api/buses/{bus['id']}/drivers", headers=admin_headers).json() == []


def test_admin_can_delete_bus_but_not_one_used_by_a_trip(client, admin_headers, db_session):
    bus = create_bus(client, admin_headers)
    assert client.delete(f"/api/buses/{bus['id']}", headers=admin_headers).status_code == 204
    assert client.delete(f"/api/buses/{bus['id']}", headers=admin_headers).status_code == 404

    route = Route(name="Trip route")
    user = User(
        username="trip-driver",
        email="trip-driver@example.test",
        password_hash="unused",
        role=UserRole.DRIVER,
    )
    db_session.add_all([route, user])
    db_session.commit()
    driver = Driver(user_id=user.id, driver_code="DRV-300", phone="0780000400")
    db_session.add(driver)
    db_session.commit()
    busy_bus = create_bus(client, admin_headers, "BUS-300")
    db_session.add(
        Trip(
            route_id=route.id,
            bus_id=busy_bus["id"],
            driver_id=driver.id,
            scheduled_start=datetime.now() + timedelta(days=1),
            status=TripStatus.SCHEDULED,
        )
    )
    db_session.commit()

    blocked = client.delete(f"/api/buses/{busy_bus['id']}", headers=admin_headers)
    assert blocked.status_code == 409


def test_driver_and_anonymous_role_rules(client, create_user, bearer_token, admin_headers):
    driver_headers = bearer_token(
        create_user("fleet-guard-driver", PASSWORD, UserRole.DRIVER), PASSWORD
    )
    assert client.get("/api/buses", headers=driver_headers).status_code == 200
    assert client.post(
        "/api/buses", headers=driver_headers, json=bus_payload("BUS-400")
    ).status_code == 403
    assert client.get("/api/buses").status_code == 401
