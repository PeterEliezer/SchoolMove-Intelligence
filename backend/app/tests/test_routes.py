"""Tests for route and stop management with role-scoped reads."""

from datetime import date, datetime, timedelta

import pytest

from app.models.bus import Bus
from app.models.common import AssignmentStatus, TripStatus, UserRole
from app.models.driver import Driver
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip

PASSWORD = "test-password-123"


def route_payload(name: str = "Musanze loop", **overrides):
    payload = {"name": name, "description": "Town circuit"}
    payload.update(overrides)
    return payload


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("routes-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def create_route(client, headers, name="Musanze loop", **overrides):
    response = client.post(
        "/api/routes", headers=headers, json=route_payload(name, **overrides)
    )
    assert response.status_code == 201, response.text
    return response.json()


def stop_payload(name="School gate", sequence=1, **overrides):
    payload = {
        "name": name,
        "latitude": -1.503,
        "longitude": 29.650,
        "sequence_number": sequence,
    }
    payload.update(overrides)
    return payload


def create_stop(client, headers, route_id, **overrides):
    response = client.post(
        f"/api/routes/{route_id}/stops", headers=headers, json=stop_payload(**overrides)
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_create_list_and_read_routes(client, admin_headers):
    created = create_route(client, admin_headers)

    assert created["name"] == "Musanze loop"
    assert created["status"] == "active"
    assert created["stops"] == []
    assert created["student_count"] == 0

    listing = client.get("/api/routes", headers=admin_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == created["id"]

    detail = client.get(f"/api/routes/{created['id']}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["description"] == "Town circuit"


def test_route_names_are_unique(client, admin_headers):
    create_route(client, admin_headers)
    duplicate = client.post(
        "/api/routes", headers=admin_headers, json=route_payload(" Musanze loop ")
    )
    assert duplicate.status_code == 409


def test_update_search_status_filter_and_pagination(client, admin_headers):
    first = create_route(client, admin_headers)
    second = create_route(client, admin_headers, "Ruhengeri loop", status="inactive")

    updated = client.patch(
        f"/api/routes/{first['id']}",
        headers=admin_headers,
        json={"description": "Updated circuit", "status": "archived"},
    )
    assert updated.status_code == 200
    assert updated.json()["description"] == "Updated circuit"

    search = client.get("/api/routes", headers=admin_headers, params={"q": "ruhengeri"})
    assert [item["id"] for item in search.json()["items"]] == [second["id"]]

    filtered = client.get("/api/routes", headers=admin_headers, params={"status": "archived"})
    assert [item["id"] for item in filtered.json()["items"]] == [first["id"]]

    paged = client.get(
        "/api/routes", headers=admin_headers, params={"limit": 1, "offset": 1}
    )
    assert paged.json()["total"] == 2
    assert len(paged.json()["items"]) == 1


def test_stop_creation_validation_ordering_update_and_delete(client, admin_headers):
    route = create_route(client, admin_headers)
    second = create_stop(client, admin_headers, route["id"], name="Sport ground", sequence=2)
    first = create_stop(client, admin_headers, route["id"], sequence=1)

    listed = client.get(f"/api/routes/{route['id']}/stops", headers=admin_headers)
    assert [item["id"] for item in listed.json()] == [first["id"], second["id"]]

    detail = client.get(f"/api/routes/{route['id']}", headers=admin_headers)
    assert [item["sequence_number"] for item in detail.json()["stops"]] == [1, 2]

    duplicate = client.post(
        f"/api/routes/{route['id']}/stops",
        headers=admin_headers,
        json=stop_payload(sequence=1),
    )
    assert duplicate.status_code == 409

    invalid = client.post(
        f"/api/routes/{route['id']}/stops",
        headers=admin_headers,
        json=stop_payload(sequence=3, latitude=120),
    )
    assert invalid.status_code == 422

    updated = client.patch(
        f"/api/stops/{second['id']}",
        headers=admin_headers,
        json={"name": "Main gate", "sequence_number": 3},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Main gate"

    assert client.delete(f"/api/stops/{first['id']}", headers=admin_headers).status_code == 204
    assert client.delete(f"/api/stops/{first['id']}", headers=admin_headers).status_code == 404


def test_stop_used_by_student_assignment_cannot_be_deleted(client, admin_headers, db_session):
    route = create_route(client, admin_headers)
    stop = create_stop(client, admin_headers, route["id"])
    student = Student(student_code="STU-ROUTE", first_name="Aline", last_name="Uwimana")
    db_session.add(student)
    db_session.commit()
    db_session.add(
        StudentTransportAssignment(
            student_id=student.id,
            route_id=route["id"],
            pickup_stop_id=stop["id"],
            effective_date=date.today(),
            status=AssignmentStatus.ACTIVE,
        )
    )
    db_session.commit()

    blocked = client.delete(f"/api/stops/{stop['id']}", headers=admin_headers)
    assert blocked.status_code == 409


def test_driver_and_guardian_read_scopes(client, create_user, bearer_token, admin_headers, db_session):
    active = create_route(client, admin_headers)
    inactive = create_route(client, admin_headers, "Night loop", status="inactive")

    driver_headers = bearer_token(
        create_user("routes-driver", PASSWORD, UserRole.DRIVER), PASSWORD
    )
    visible = client.get("/api/routes", headers=driver_headers)
    assert [item["id"] for item in visible.json()["items"]] == [active["id"]]

    parent_user = create_user("routes-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(name="Parent Route", phone="0780000500", user_id=parent_user.id)
    student = Student(student_code="STU-ROUTE-SCOPE", first_name="Jean", last_name="Uwimana")
    db_session.add_all([guardian, student])
    db_session.commit()
    db_session.add_all(
        [
            StudentGuardian(student_id=student.id, guardian_id=guardian.id, is_primary=True),
            StudentTransportAssignment(
                student_id=student.id,
                route_id=inactive["id"],
                effective_date=date.today(),
                status=AssignmentStatus.ACTIVE,
            ),
        ]
    )
    db_session.commit()

    guardian_headers = bearer_token(parent_user, PASSWORD)
    scoped = client.get("/api/routes", headers=guardian_headers)
    assert [item["id"] for item in scoped.json()["items"]] == [inactive["id"]]
    assert client.get(f"/api/routes/{active['id']}", headers=guardian_headers).status_code == 404

    student_count = client.get(f"/api/routes/{inactive['id']}", headers=admin_headers)
    assert student_count.json()["student_count"] == 1


def test_admin_can_delete_route_but_not_one_used_by_a_trip(
    client, create_user, admin_headers, db_session
):
    route = create_route(client, admin_headers)
    create_stop(client, admin_headers, route["id"])
    assert client.delete(f"/api/routes/{route['id']}", headers=admin_headers).status_code == 204
    assert client.delete(f"/api/routes/{route['id']}", headers=admin_headers).status_code == 404

    busy = create_route(client, admin_headers, "Busy loop")
    user = create_user("routes-trip-driver", PASSWORD, UserRole.DRIVER)
    driver = Driver(user_id=user.id, driver_code="DRV-ROUTE", phone="0780000600")
    bus = Bus(registration_number="BUS-ROUTE", capacity=30)
    db_session.add_all([driver, bus])
    db_session.commit()
    db_session.add(
        Trip(
            route_id=busy["id"],
            bus_id=bus.id,
            driver_id=driver.id,
            scheduled_start=datetime.now() + timedelta(days=1),
            status=TripStatus.SCHEDULED,
        )
    )
    db_session.commit()

    blocked = client.delete(f"/api/routes/{busy['id']}", headers=admin_headers)
    assert blocked.status_code == 409


def test_non_admin_writes_are_forbidden(client, create_user, bearer_token, admin_headers):
    for role in (UserRole.DRIVER, UserRole.GUARDIAN):
        headers = bearer_token(create_user(f"routes-{role.value}-writer", PASSWORD, role), PASSWORD)
        assert client.post(
            "/api/routes", headers=headers, json=route_payload(f"Forbidden {role.value}")
        ).status_code == 403

    assert client.get("/api/routes").status_code == 401
