"""Tests for GPS ingestion, history, trip tracks and role scoping."""

from datetime import date, datetime, timedelta, timezone

import pytest

from app.models.bus import Bus, BusDriverAssignment
from app.models.common import AssignmentStatus, TripStatus, TripType, UserRole
from app.models.driver import Driver
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip as TripModel

PASSWORD = "test-password-123"


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("gps-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def utc_now() -> datetime:
    """Naive UTC timestamp, matching how the backend stores GPS times."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def create_route(db_session, name: str, code: str = "GPS") -> Route:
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
    db_session, create_user, username="gps-driver", code="DRV-GPS"
):
    user = create_user(username, PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=user.id, driver_code=code, phone="0780001200")
    db_session.add(driver)
    db_session.commit()
    db_session.refresh(driver)
    return user, driver


def assign_driver(db_session, bus: Bus, driver: Driver) -> BusDriverAssignment:
    assignment = BusDriverAssignment(
        bus_id=bus.id,
        driver_id=driver.id,
        effective_date=date.today(),
        status=AssignmentStatus.ACTIVE,
    )
    db_session.add(assignment)
    db_session.commit()
    db_session.refresh(assignment)
    return assignment


def create_student(db_session, code: str, first="Aline", last="Uwimana") -> Student:
    student = Student(student_code=code, first_name=first, last_name=last)
    db_session.add(student)
    db_session.commit()
    db_session.refresh(student)
    return student


def assign_student(db_session, student: Student, route: Route, bus: Bus) -> StudentTransportAssignment:
    assignment = StudentTransportAssignment(
        student_id=student.id,
        route_id=route.id,
        bus_id=bus.id,
        effective_date=date.today(),
        status=AssignmentStatus.ACTIVE,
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


def post_position(client, headers, bus_id: int, **overrides):
    payload = {"bus_id": bus_id, "latitude": -1.503, "longitude": 29.65}
    payload.update(overrides)
    return client.post("/api/gps-positions", headers=headers, json=payload)


def test_position_history_latest_and_trip_track(client, admin_headers, db_session, create_user):
    route = create_route(db_session, "GPS loop")
    bus_a = create_bus(db_session, "BUS-GPS-A")
    bus_b = create_bus(db_session, "BUS-GPS-B")
    _, driver = create_driver_profile(db_session, create_user)
    trip_a = create_trip(db_session, route, bus_a, driver)
    trip_b = create_trip(db_session, route, bus_b, driver)
    now = utc_now()

    first = post_position(
        client,
        admin_headers,
        bus_a.id,
        trip_id=trip_a.id,
        accuracy=4.5,
        recorded_at=(now - timedelta(minutes=10)).isoformat(),
    )
    assert first.status_code == 201, first.text
    first_body = first.json()
    assert first_body["bus_id"] == bus_a.id
    assert first_body["trip_id"] == trip_a.id
    assert first_body["source"] == "manual"
    assert first_body["accuracy"] == 4.5
    assert first_body["bus"]["registration_number"] == "BUS-GPS-A"
    assert first_body["trip"]["route_name"] == route.name
    assert first_body["trip"]["status"] == "active"

    second = post_position(
        client,
        admin_headers,
        bus_a.id,
        trip_id=trip_a.id,
        source="simulation",
        recorded_at=(now - timedelta(minutes=2)).isoformat(),
    )
    assert second.status_code == 201, second.text
    third = post_position(
        client,
        admin_headers,
        bus_b.id,
        trip_id=trip_b.id,
        source="device",
        recorded_at=(now - timedelta(minutes=1)).isoformat(),
    )
    assert third.status_code == 201, third.text

    listing = client.get("/api/gps-positions", headers=admin_headers)
    assert listing.status_code == 200, listing.text
    body = listing.json()
    assert body["total"] == 3
    assert [item["id"] for item in body["items"]] == [
        third.json()["id"],
        second.json()["id"],
        first.json()["id"],
    ]

    by_bus = client.get(
        "/api/gps-positions", headers=admin_headers, params={"bus_id": bus_a.id}
    )
    assert [item["id"] for item in by_bus.json()["items"]] == [
        second.json()["id"],
        first.json()["id"],
    ]
    by_trip = client.get(
        "/api/gps-positions", headers=admin_headers, params={"trip_id": trip_a.id}
    )
    assert [item["id"] for item in by_trip.json()["items"]] == [
        second.json()["id"],
        first.json()["id"],
    ]
    by_source = client.get(
        "/api/gps-positions", headers=admin_headers, params={"source": "simulation"}
    )
    assert [item["id"] for item in by_source.json()["items"]] == [second.json()["id"]]

    recent = client.get(
        "/api/gps-positions",
        headers=admin_headers,
        params={"since": (now - timedelta(minutes=5)).isoformat()},
    )
    assert [item["id"] for item in recent.json()["items"]] == [
        third.json()["id"],
        second.json()["id"],
    ]
    older = client.get(
        "/api/gps-positions",
        headers=admin_headers,
        params={"until": (now - timedelta(minutes=5)).isoformat()},
    )
    assert [item["id"] for item in older.json()["items"]] == [first.json()["id"]]

    paged = client.get(
        "/api/gps-positions", headers=admin_headers, params={"limit": 1, "offset": 1}
    )
    assert paged.json()["total"] == 3
    assert [item["id"] for item in paged.json()["items"]] == [second.json()["id"]]

    latest = client.get("/api/gps-positions/latest", headers=admin_headers)
    assert latest.status_code == 200, latest.text
    latest_body = latest.json()
    assert latest_body["count"] == 2
    latest_by_bus = {item["bus_id"]: item for item in latest_body["items"]}
    assert latest_by_bus[bus_a.id]["id"] == second.json()["id"]
    assert latest_by_bus[bus_b.id]["id"] == third.json()["id"]

    detail = client.get(f"/api/gps-positions/{first.json()['id']}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["accuracy"] == 4.5
    assert client.get("/api/gps-positions/999999", headers=admin_headers).status_code == 404

    track = client.get(f"/api/trips/{trip_a.id}/track", headers=admin_headers)
    assert track.status_code == 200, track.text
    assert track.json()["total"] == 2
    assert [item["id"] for item in track.json()["items"]] == [
        first.json()["id"],
        second.json()["id"],
    ]


def test_position_validation(client, admin_headers, db_session, create_user):
    route = create_route(db_session, "GPS validation")
    bus = create_bus(db_session, "BUS-GPS-VALID")
    other_bus = create_bus(db_session, "BUS-GPS-VALID-2")
    _, driver = create_driver_profile(db_session, create_user)
    trip = create_trip(db_session, route, bus, driver)
    other_trip = create_trip(db_session, route, other_bus, driver)

    assert post_position(client, admin_headers, 999999).status_code == 422
    assert (
        post_position(
            client, admin_headers, bus.id, trip_id=999999
        ).status_code
        == 422
    )
    assert (
        post_position(
            client, admin_headers, bus.id, trip_id=other_trip.id
        ).status_code
        == 422
    )
    assert post_position(client, admin_headers, bus.id, latitude=91).status_code == 422
    assert post_position(client, admin_headers, bus.id, longitude=-181).status_code == 422
    assert post_position(client, admin_headers, bus.id, accuracy=-1).status_code == 422
    assert (
        post_position(
            client,
            admin_headers,
            bus.id,
            recorded_at=(utc_now() + timedelta(hours=1)).isoformat(),
        ).status_code
        == 422
    )
    assert post_position(client, admin_headers, bus.id, raw_image="base64").status_code == 422
    assert post_position(client, admin_headers, bus.id, source="satellite").status_code == 422

    without_trip = post_position(client, admin_headers, bus.id)
    assert without_trip.status_code == 201, without_trip.text
    assert without_trip.json()["trip_id"] is None
    assert without_trip.json()["trip"] is None

    aware = post_position(
        client,
        admin_headers,
        bus.id,
        trip_id=trip.id,
        recorded_at=(utc_now() - timedelta(minutes=1)).replace(tzinfo=timezone.utc).isoformat(),
    )
    assert aware.status_code == 201, aware.text
    assert aware.json()["trip_id"] == trip.id


def test_role_scoping_for_positions_and_tracks(
    client, create_user, bearer_token, admin_headers, db_session
):
    own_user, own_driver = create_driver_profile(
        db_session, create_user, "gps-own-driver", "DRV-GPS-OWN"
    )
    other_user, other_driver = create_driver_profile(
        db_session, create_user, "gps-other-driver", "DRV-GPS-OTHER"
    )
    own_route = create_route(db_session, "GPS own loop", "OWN")
    other_route = create_route(db_session, "GPS other loop", "OTHER")
    own_bus = create_bus(db_session, "BUS-GPS-OWN")
    other_bus = create_bus(db_session, "BUS-GPS-OTHER")
    assign_driver(db_session, own_bus, own_driver)
    assign_driver(db_session, other_bus, other_driver)
    own_student = create_student(db_session, "STU-GPS-OWN")
    other_student = create_student(db_session, "STU-GPS-OTHER")
    assign_student(db_session, own_student, own_route, own_bus)
    assign_student(db_session, other_student, other_route, other_bus)
    own_trip = create_trip(db_session, own_route, own_bus, own_driver)
    other_trip = create_trip(db_session, other_route, other_bus, other_driver)

    own_position = post_position(
        client, admin_headers, own_bus.id, trip_id=own_trip.id
    ).json()
    other_position = post_position(
        client, admin_headers, other_bus.id, trip_id=other_trip.id
    ).json()

    own_headers = bearer_token(own_user, PASSWORD)
    own_listing = client.get("/api/gps-positions", headers=own_headers)
    assert [item["id"] for item in own_listing.json()["items"]] == [own_position["id"]]
    assert own_listing.json()["total"] == 1
    assert (
        client.get(
            f"/api/gps-positions/{other_position['id']}", headers=own_headers
        ).status_code
        == 404
    )

    own_latest = client.get("/api/gps-positions/latest", headers=own_headers)
    assert [item["bus_id"] for item in own_latest.json()["items"]] == [own_bus.id]

    bus_only = post_position(client, own_headers, own_bus.id)
    assert bus_only.status_code == 201, bus_only.text
    on_own_trip = post_position(client, own_headers, own_bus.id, trip_id=own_trip.id)
    assert on_own_trip.status_code == 201, on_own_trip.text
    assert post_position(client, own_headers, other_bus.id).status_code == 403
    assert (
        post_position(
            client, own_headers, other_bus.id, trip_id=other_trip.id
        ).status_code
        == 403
    )

    assert (
        client.get(f"/api/trips/{own_trip.id}/track", headers=own_headers).status_code
        == 200
    )
    assert (
        client.get(f"/api/trips/{other_trip.id}/track", headers=own_headers).status_code
        == 404
    )

    parent = create_user("gps-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="GPS Parent", phone="0780001300", user_id=parent.id)
    db_session.add(guardian)
    db_session.commit()
    db_session.add(
        StudentGuardian(student_id=own_student.id, guardian_id=guardian.id, is_primary=True)
    )
    db_session.commit()
    guardian_headers = bearer_token(parent, PASSWORD)

    guardian_listing = client.get("/api/gps-positions", headers=guardian_headers)
    assert {item["bus_id"] for item in guardian_listing.json()["items"]} == {own_bus.id}
    assert (
        client.get(
            f"/api/gps-positions/{other_position['id']}", headers=guardian_headers
        ).status_code
        == 404
    )
    assert (
        post_position(client, guardian_headers, own_bus.id).status_code == 403
    )
    assert (
        client.get(f"/api/trips/{own_trip.id}/track", headers=guardian_headers).status_code
        == 200
    )
    assert (
        client.get(f"/api/trips/{other_trip.id}/track", headers=guardian_headers).status_code
        == 404
    )

    unlinked_parent = create_user("gps-unlinked-parent", PASSWORD, UserRole.GUARDIAN)
    unlinked_headers = bearer_token(unlinked_parent, PASSWORD)
    empty = client.get("/api/gps-positions", headers=unlinked_headers)
    assert empty.status_code == 200
    assert empty.json()["total"] == 0
    assert client.get("/api/gps-positions/latest", headers=unlinked_headers).json()["count"] == 0

    no_profile_user = create_user("gps-no-profile", PASSWORD, UserRole.DRIVER)
    no_profile_headers = bearer_token(no_profile_user, PASSWORD)
    assert (
        client.get("/api/gps-positions", headers=no_profile_headers).json()["total"] == 0
    )
    assert post_position(client, no_profile_headers, own_bus.id).status_code == 403

    assert client.get("/api/gps-positions").status_code == 401
    assert client.get("/api/gps-positions/latest").status_code == 401
    assert client.get(f"/api/gps-positions/{own_position['id']}").status_code == 401
    assert client.post("/api/gps-positions", json={"bus_id": own_bus.id}).status_code == 401
    assert client.get(f"/api/trips/{own_trip.id}/track").status_code == 401
    assert other_user.id != own_user.id
