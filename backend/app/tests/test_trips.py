"""Tests for trip scheduling, lifecycle transitions and role scoping."""

from datetime import date, datetime, timedelta

import pytest

from app.models.bus import Bus
from app.models.common import AssignmentStatus, TripStatus, TripType, UserRole
from app.models.driver import Driver
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip as TripModel

PASSWORD = "test-password-123"


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("trips-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def future_start(days: int = 1) -> str:
    return (datetime.now() + timedelta(days=days)).replace(microsecond=0).isoformat()


def create_route(db_session, name: str, code: str = "TR") -> Route:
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


def create_driver_profile(db_session, create_user, username="trips-driver", code="DRV-TRIP"):
    user = create_user(username, PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=user.id, driver_code=code, phone="0780000800")
    db_session.add(driver)
    db_session.commit()
    db_session.refresh(driver)
    return user, driver


def trip_payload(route_id: int, bus_id: int, driver_id: int, **overrides):
    payload = {
        "route_id": route_id,
        "bus_id": bus_id,
        "driver_id": driver_id,
        "trip_type": TripType.MORNING.value,
        "scheduled_start": future_start(),
    }
    payload.update(overrides)
    return payload


def create_trip(client, headers, route_id: int, bus_id: int, driver_id: int, **overrides):
    response = client.post(
        "/api/trips",
        headers=headers,
        json=trip_payload(route_id, bus_id, driver_id, **overrides),
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_schedule_list_and_read_trips(client, admin_headers, db_session, create_user):
    route = create_route(db_session, "North loop")
    bus = create_bus(db_session, "BUS-TRIP-001")
    _, driver = create_driver_profile(db_session, create_user)

    created = create_trip(client, admin_headers, route.id, bus.id, driver.id)
    assert created["status"] == "scheduled"
    assert created["actual_start"] is None
    assert created["actual_end"] is None
    assert created["route"]["name"] == route.name
    assert created["bus"]["registration_number"] == bus.registration_number
    assert created["driver"]["driver_code"] == driver.driver_code
    assert created["driver"]["name"] == "trips-driver"
    assert created["created_at"]

    listing = client.get("/api/trips", headers=admin_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == created["id"]

    detail = client.get(f"/api/trips/{created['id']}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["trip_type"] == "morning"

    for params, expected in (
        ({"q": "north"}, [created["id"]]),
        ({"status": "scheduled"}, [created["id"]]),
        ({"trip_type": "morning"}, [created["id"]]),
        ({"route_id": route.id}, [created["id"]]),
        ({"bus_id": bus.id}, [created["id"]]),
        ({"driver_id": driver.id}, [created["id"]]),
    ):
        response = client.get("/api/trips", headers=admin_headers, params=params)
        assert [item["id"] for item in response.json()["items"]] == expected

    paged = client.get(
        "/api/trips", headers=admin_headers, params={"limit": 1, "offset": 1}
    )
    assert paged.json()["total"] == 1
    assert paged.json()["items"] == []


def test_reference_validation_and_extra_fields_rejected(
    client, admin_headers, db_session, create_user
):
    route = create_route(db_session, "Validation loop")
    bus = create_bus(db_session, "BUS-TRIP-VALIDATE")
    _, driver = create_driver_profile(db_session, create_user)

    missing_route = client.post(
        "/api/trips",
        headers=admin_headers,
        json=trip_payload(999999, bus.id, driver.id),
    )
    assert missing_route.status_code == 422

    missing_bus = client.post(
        "/api/trips",
        headers=admin_headers,
        json=trip_payload(route.id, 999999, driver.id),
    )
    assert missing_bus.status_code == 422

    missing_driver = client.post(
        "/api/trips",
        headers=admin_headers,
        json=trip_payload(route.id, bus.id, 999999),
    )
    assert missing_driver.status_code == 422

    invalid_id = client.post(
        "/api/trips",
        headers=admin_headers,
        json=trip_payload(route.id, bus.id, driver.id) | {"bus_id": 0},
    )
    assert invalid_id.status_code == 422

    forced_status = client.post(
        "/api/trips",
        headers=admin_headers,
        json=trip_payload(route.id, bus.id, driver.id, status="active"),
    )
    assert forced_status.status_code == 422

    trip = create_trip(client, admin_headers, route.id, bus.id, driver.id)
    patched_status = client.patch(
        f"/api/trips/{trip['id']}",
        headers=admin_headers,
        json={"status": "completed"},
    )
    assert patched_status.status_code == 422
    assert (
        client.get(f"/api/trips/{trip['id']}", headers=admin_headers).json()["status"]
        == "scheduled"
    )


def test_update_reschedules_and_reassigns(client, admin_headers, db_session, create_user):
    route = create_route(db_session, "Original loop")
    other_route = create_route(db_session, "Replacement loop", "R2")
    bus = create_bus(db_session, "BUS-TRIP-UPDATE")
    other_bus = create_bus(db_session, "BUS-TRIP-UPDATE-2")
    _, driver = create_driver_profile(db_session, create_user)
    _, other_driver = create_driver_profile(db_session, create_user, "trips-driver-2", "DRV-TRIP-2")

    trip = create_trip(client, admin_headers, route.id, bus.id, driver.id)
    new_start = future_start(3)
    updated = client.patch(
        f"/api/trips/{trip['id']}",
        headers=admin_headers,
        json={
            "route_id": other_route.id,
            "bus_id": other_bus.id,
            "driver_id": other_driver.id,
            "trip_type": "afternoon",
            "scheduled_start": new_start,
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["route"]["name"] == other_route.name
    assert body["bus"]["registration_number"] == other_bus.registration_number
    assert body["driver"]["driver_code"] == "DRV-TRIP-2"
    assert body["trip_type"] == "afternoon"
    assert body["scheduled_start"] == new_start
    assert body["status"] == "scheduled"

    missing = client.patch(
        "/api/trips/999999",
        headers=admin_headers,
        json={"scheduled_start": new_start},
    )
    assert missing.status_code == 404


def test_update_rejects_nulls_and_active_reassign_conflict(
    client, admin_headers, db_session, create_user
):
    route = create_route(db_session, "Guard loop")
    bus = create_bus(db_session, "BUS-TRIP-GUARD")
    other_bus = create_bus(db_session, "BUS-TRIP-GUARD-2")
    _, driver = create_driver_profile(db_session, create_user)
    _, other_driver = create_driver_profile(db_session, create_user, "trips-driver-3", "DRV-TRIP-3")

    trip = create_trip(client, admin_headers, route.id, bus.id, driver.id)
    null_update = client.patch(
        f"/api/trips/{trip['id']}", headers=admin_headers, json={"bus_id": None}
    )
    assert null_update.status_code == 422
    assert client.get(f"/api/trips/{trip['id']}", headers=admin_headers).json()["bus_id"] == bus.id

    assert client.post(f"/api/trips/{trip['id']}/start", headers=admin_headers).status_code == 200
    other = create_trip(
        client, admin_headers, route.id, other_bus.id, other_driver.id, trip_type="other"
    )
    assert client.post(f"/api/trips/{other['id']}/start", headers=admin_headers).status_code == 200

    conflict = client.patch(
        f"/api/trips/{trip['id']}", headers=admin_headers, json={"bus_id": other_bus.id}
    )
    assert conflict.status_code == 409
    assert client.get(f"/api/trips/{trip['id']}", headers=admin_headers).json()["bus_id"] == bus.id


def test_lifecycle_start_complete_and_active_slot_conflict(
    client, admin_headers, db_session, create_user
):
    route = create_route(db_session, "Lifecycle loop")
    bus = create_bus(db_session, "BUS-TRIP-LIFECYCLE")
    _, driver = create_driver_profile(db_session, create_user)
    first = create_trip(client, admin_headers, route.id, bus.id, driver.id)
    second = create_trip(client, admin_headers, route.id, bus.id, driver.id, trip_type="afternoon")

    started = client.post(f"/api/trips/{first['id']}/start", headers=admin_headers)
    assert started.status_code == 200, started.text
    assert started.json()["status"] == "active"
    assert started.json()["actual_start"] is not None

    conflict = client.post(f"/api/trips/{second['id']}/start", headers=admin_headers)
    assert conflict.status_code == 409
    assert client.get(f"/api/trips/{second['id']}", headers=admin_headers).json()["status"] == "scheduled"

    completed = client.post(f"/api/trips/{first['id']}/complete", headers=admin_headers)
    assert completed.status_code == 200
    assert completed.json()["status"] == "completed"
    assert completed.json()["actual_end"] is not None

    assert client.post(f"/api/trips/{first['id']}/complete", headers=admin_headers).status_code == 409
    restarted = client.post(f"/api/trips/{second['id']}/start", headers=admin_headers)
    assert restarted.status_code == 200

    live = db_session.get(TripModel, second["id"])
    assert live is not None
    assert live.status is TripStatus.ACTIVE


def test_delay_cancel_and_illegal_transitions(client, admin_headers, db_session, create_user):
    route = create_route(db_session, "Delay loop")
    bus = create_bus(db_session, "BUS-TRIP-DELAY")
    _, driver = create_driver_profile(db_session, create_user)
    trip = create_trip(client, admin_headers, route.id, bus.id, driver.id)

    delayed = client.post(f"/api/trips/{trip['id']}/delay", headers=admin_headers)
    assert delayed.status_code == 200
    assert delayed.json()["status"] == "delayed"
    assert client.post(f"/api/trips/{trip['id']}/delay", headers=admin_headers).status_code == 409

    cancelled = client.post(f"/api/trips/{trip['id']}/cancel", headers=admin_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert client.post(f"/api/trips/{trip['id']}/start", headers=admin_headers).status_code == 409
    assert client.post(f"/api/trips/{trip['id']}/complete", headers=admin_headers).status_code == 409

    fresh = create_trip(client, admin_headers, route.id, bus.id, driver.id, trip_type="other")
    assert client.post(f"/api/trips/{fresh['id']}/complete", headers=admin_headers).status_code == 409
    started = client.post(f"/api/trips/{fresh['id']}/start", headers=admin_headers)
    assert started.status_code == 200
    assert client.post(f"/api/trips/{fresh['id']}/cancel", headers=admin_headers).status_code == 409


def test_driver_manages_own_trip_and_scoping(
    client, create_user, bearer_token, admin_headers, db_session
):
    user, driver = create_driver_profile(db_session, create_user, "own-trip-driver", "DRV-OWN")
    other_user, other_driver = create_driver_profile(
        db_session, create_user, "other-trip-driver", "DRV-OTHER"
    )
    route = create_route(db_session, "Driver loop")
    bus = create_bus(db_session, "BUS-TRIP-DRIVER-1")
    other_bus = create_bus(db_session, "BUS-TRIP-DRIVER-2")
    own = create_trip(client, admin_headers, route.id, bus.id, driver.id)
    other = create_trip(client, admin_headers, route.id, other_bus.id, other_driver.id)

    headers = bearer_token(user, PASSWORD)
    listing = client.get("/api/trips", headers=headers)
    assert [item["id"] for item in listing.json()["items"]] == [own["id"]]
    assert client.get(f"/api/trips/{other['id']}", headers=headers).status_code == 404

    started = client.post(f"/api/trips/{own['id']}/start", headers=headers)
    assert started.status_code == 200
    assert client.post(f"/api/trips/{other['id']}/start", headers=headers).status_code == 404
    assert client.post(f"/api/trips/{own['id']}/complete", headers=headers).status_code == 200

    assert client.post(
        f"/api/trips/{own['id']}/start", headers=admin_headers
    ).status_code == 409
    admin_started_other = client.post(f"/api/trips/{other['id']}/start", headers=admin_headers)
    assert admin_started_other.status_code == 200

    guardian_headers = bearer_token(
        create_user("trips-guardian", PASSWORD, UserRole.GUARDIAN), PASSWORD
    )
    assert client.get(f"/api/trips/{own['id']}", headers=guardian_headers).status_code == 404
    assert client.post(f"/api/trips/{other['id']}/start", headers=guardian_headers).status_code == 404
    assert other_user.id != user.id


def test_guardian_sees_trips_for_linked_children(
    client, create_user, bearer_token, admin_headers, db_session
):
    parent = create_user("trips-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="Parent Trips", phone="0780000900", user_id=parent.id)
    student = Student(student_code="STU-TRIP", first_name="Aline", last_name="Uwimana")
    db_session.add_all([guardian, student])
    db_session.commit()
    db_session.add(
        StudentGuardian(student_id=student.id, guardian_id=guardian.id, is_primary=True)
    )
    db_session.commit()

    route = create_route(db_session, "Scoped trip loop")
    other_route = create_route(db_session, "Unscoped trip loop", "U")
    bus = create_bus(db_session, "BUS-TRIP-SCOPE")
    _, driver = create_driver_profile(db_session, create_user)
    db_session.add(
        StudentTransportAssignment(
            student_id=student.id,
            route_id=route.id,
            effective_date=date.today(),
            status=AssignmentStatus.ACTIVE,
        )
    )
    db_session.commit()

    visible = create_trip(client, admin_headers, route.id, bus.id, driver.id)
    hidden = create_trip(client, admin_headers, other_route.id, bus.id, driver.id, trip_type="other")

    headers = bearer_token(parent, PASSWORD)
    listing = client.get("/api/trips", headers=headers)
    assert [item["id"] for item in listing.json()["items"]] == [visible["id"]]
    assert client.get(f"/api/trips/{visible['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/trips/{hidden['id']}", headers=headers).status_code == 404
    assert client.post(f"/api/trips/{visible['id']}/start", headers=headers).status_code == 403


def test_admin_can_delete_trip(client, admin_headers, db_session, create_user):
    route = create_route(db_session, "Delete trip loop")
    bus = create_bus(db_session, "BUS-TRIP-DELETE")
    _, driver = create_driver_profile(db_session, create_user)
    trip = create_trip(client, admin_headers, route.id, bus.id, driver.id)

    deleted = client.delete(f"/api/trips/{trip['id']}", headers=admin_headers)
    assert deleted.status_code == 204
    assert client.delete(f"/api/trips/{trip['id']}", headers=admin_headers).status_code == 404

    assert client.get("/api/trips").status_code == 401
    assert client.post(
        "/api/trips",
        json=trip_payload(route.id, bus.id, driver.id),
    ).status_code == 401
