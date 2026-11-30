"""Tests for student transport assignment management and role scoping."""

from datetime import date

import pytest

from app.models.bus import Bus
from app.models.common import AssignmentStatus, PersonStatus, UserRole
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, Stop
from app.models.student import Student

PASSWORD = "test-password-123"


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("assignments-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def create_student(db_session, code: str) -> Student:
    student = Student(student_code=code, first_name="Aline", last_name="Uwimana")
    db_session.add(student)
    db_session.commit()
    db_session.refresh(student)
    return student


def create_route(db_session, name: str) -> Route:
    route = Route(name=name)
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


def create_stop(db_session, route_id: int, name: str, sequence: int) -> Stop:
    stop = Stop(
        route_id=route_id,
        name=name,
        latitude=-1.5,
        longitude=29.6,
        sequence_number=sequence,
    )
    db_session.add(stop)
    db_session.commit()
    db_session.refresh(stop)
    return stop


def assignment_payload(student_id: int, route_id: int, **overrides):
    payload = {
        "student_id": student_id,
        "route_id": route_id,
        "effective_date": date.today().isoformat(),
    }
    payload.update(overrides)
    return payload


def create_assignment(client, headers, student_id: int, route_id: int, **overrides):
    response = client.post(
        "/api/transport-assignments",
        headers=headers,
        json=assignment_payload(student_id, route_id, **overrides),
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_create_list_and_read_assignments(client, admin_headers, db_session):
    student = create_student(db_session, "STU-ASSIGN-001")
    route = create_route(db_session, "North loop")
    bus = create_bus(db_session, "BUS-ASSIGN-001")
    pickup = create_stop(db_session, route.id, "School gate", 1)
    dropoff = create_stop(db_session, route.id, "Village stop", 2)

    created = create_assignment(
        client,
        admin_headers,
        student.id,
        route.id,
        bus_id=bus.id,
        pickup_stop_id=pickup.id,
        dropoff_stop_id=dropoff.id,
    )
    assert created["effective_date"] == date.today().isoformat()
    assert created["status"] == "active"
    assert created["student"]["student_code"] == "STU-ASSIGN-001"
    assert created["student"]["status"] == "active"
    assert created["route"]["name"] == "North loop"
    assert created["bus"]["registration_number"] == "BUS-ASSIGN-001"
    assert created["pickup_stop"]["name"] == "School gate"
    assert created["dropoff_stop"]["sequence_number"] == 2

    listing = client.get("/api/transport-assignments", headers=admin_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == created["id"]

    detail = client.get(
        f"/api/transport-assignments/{created['id']}", headers=admin_headers
    )
    assert detail.status_code == 200
    assert detail.json()["student"]["first_name"] == "Aline"

    route_detail = client.get(f"/api/routes/{route.id}", headers=admin_headers)
    assert route_detail.json()["student_count"] == 1


def test_list_filters_search_and_pagination(client, admin_headers, db_session):
    student = create_student(db_session, "STU-FILTER")
    other_student = create_student(db_session, "STU-OTHER")
    route = create_route(db_session, "Search loop")
    other_route = create_route(db_session, "Night loop")
    bus = create_bus(db_session, "BUS-FILTER")

    first = create_assignment(
        client, admin_headers, student.id, route.id, bus_id=bus.id
    )
    second = create_assignment(
        client,
        admin_headers,
        other_student.id,
        other_route.id,
        status="inactive",
    )

    search = client.get(
        "/api/transport-assignments", headers=admin_headers, params={"q": "search"}
    )
    assert [item["id"] for item in search.json()["items"]] == [first["id"]]

    status = client.get(
        "/api/transport-assignments",
        headers=admin_headers,
        params={"status": "inactive"},
    )
    assert [item["id"] for item in status.json()["items"]] == [second["id"]]

    by_student = client.get(
        "/api/transport-assignments",
        headers=admin_headers,
        params={"student_id": other_student.id},
    )
    assert [item["id"] for item in by_student.json()["items"]] == [second["id"]]

    by_route = client.get(
        "/api/transport-assignments",
        headers=admin_headers,
        params={"route_id": route.id},
    )
    assert [item["id"] for item in by_route.json()["items"]] == [first["id"]]

    by_bus = client.get(
        "/api/transport-assignments",
        headers=admin_headers,
        params={"bus_id": bus.id},
    )
    assert [item["id"] for item in by_bus.json()["items"]] == [first["id"]]

    paged = client.get(
        "/api/transport-assignments",
        headers=admin_headers,
        params={"limit": 1, "offset": 1},
    )
    assert paged.json()["total"] == 2
    assert len(paged.json()["items"]) == 1


def test_references_stops_and_duplicates_are_validated(client, admin_headers, db_session):
    student = create_student(db_session, "STU-VALIDATE")
    route = create_route(db_session, "Validation loop")
    other_route = create_route(db_session, "Other loop")
    bus = create_bus(db_session, "BUS-VALIDATE")
    stop = create_stop(db_session, route.id, "Gate", 1)

    missing_student = client.post(
        "/api/transport-assignments",
        headers=admin_headers,
        json=assignment_payload(999999, route.id),
    )
    assert missing_student.status_code == 422

    missing_route = client.post(
        "/api/transport-assignments",
        headers=admin_headers,
        json=assignment_payload(student.id, 999999),
    )
    assert missing_route.status_code == 422

    missing_bus = client.post(
        "/api/transport-assignments",
        headers=admin_headers,
        json=assignment_payload(student.id, route.id, bus_id=999999),
    )
    assert missing_bus.status_code == 422

    wrong_route_stop = client.post(
        "/api/transport-assignments",
        headers=admin_headers,
        json=assignment_payload(
            student.id, route.id, pickup_stop_id=create_stop(
                db_session, other_route.id, "Wrong gate", 1
            ).id
        ),
    )
    assert wrong_route_stop.status_code == 422

    invalid_id = client.post(
        "/api/transport-assignments",
        headers=admin_headers,
        json=assignment_payload(student.id, route.id, bus_id=0),
    )
    assert invalid_id.status_code == 422

    first = create_assignment(
        client,
        admin_headers,
        student.id,
        route.id,
        bus_id=bus.id,
        pickup_stop_id=stop.id,
    )
    duplicate = client.post(
        "/api/transport-assignments",
        headers=admin_headers,
        json=assignment_payload(student.id, route.id),
    )
    assert duplicate.status_code == 409

    inactive_duplicate = create_assignment(
        client, admin_headers, student.id, route.id, status="inactive"
    )
    assert inactive_duplicate["status"] == "inactive"
    assert first["id"] != inactive_duplicate["id"]


def test_update_validates_new_route_and_duplicate_activation(client, admin_headers, db_session):
    student = create_student(db_session, "STU-UPDATE")
    route = create_route(db_session, "Update loop")
    other_route = create_route(db_session, "Replacement loop")
    bus = create_bus(db_session, "BUS-UPDATE")
    stop = create_stop(db_session, route.id, "Old gate", 1)
    other_stop = create_stop(db_session, other_route.id, "New gate", 1)

    assignment = create_assignment(
        client,
        admin_headers,
        student.id,
        route.id,
        bus_id=bus.id,
        pickup_stop_id=stop.id,
    )

    updated = client.patch(
        f"/api/transport-assignments/{assignment['id']}",
        headers=admin_headers,
        json={"pickup_stop_id": None, "dropoff_stop_id": stop.id, "status": "inactive"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["pickup_stop"] is None
    assert updated.json()["dropoff_stop"]["name"] == "Old gate"
    assert updated.json()["status"] == "inactive"

    duplicate = create_assignment(client, admin_headers, student.id, route.id)
    reactivate = client.patch(
        f"/api/transport-assignments/{assignment['id']}",
        headers=admin_headers,
        json={"status": "active"},
    )
    assert reactivate.status_code == 409
    assert client.get(
        f"/api/transport-assignments/{duplicate['id']}", headers=admin_headers
    ).json()["status"] == "active"

    wrong_route = client.patch(
        f"/api/transport-assignments/{assignment['id']}",
        headers=admin_headers,
        json={"route_id": other_route.id, "pickup_stop_id": stop.id},
    )
    assert wrong_route.status_code == 422

    switched = client.patch(
        f"/api/transport-assignments/{assignment['id']}",
        headers=admin_headers,
        json={
            "route_id": other_route.id,
            "pickup_stop_id": other_stop.id,
            "dropoff_stop_id": None,
        },
    )
    assert switched.status_code == 200
    assert switched.json()["route"]["name"] == "Replacement loop"
    assert switched.json()["pickup_stop"]["name"] == "New gate"

    missing = client.patch(
        "/api/transport-assignments/999999",
        headers=admin_headers,
        json={"status": "active"},
    )
    assert missing.status_code == 404


def test_admin_can_delete_assignment(client, admin_headers, db_session):
    student = create_student(db_session, "STU-DELETE")
    route = create_route(db_session, "Delete loop")
    assignment = create_assignment(client, admin_headers, student.id, route.id)

    deleted = client.delete(
        f"/api/transport-assignments/{assignment['id']}", headers=admin_headers
    )
    assert deleted.status_code == 204
    assert client.delete(
        f"/api/transport-assignments/{assignment['id']}", headers=admin_headers
    ).status_code == 404

    route_detail = client.get(f"/api/routes/{route.id}", headers=admin_headers)
    assert route_detail.json()["student_count"] == 0


def test_guardian_scoping_and_driver_forbidden(
    client, create_user, bearer_token, admin_headers, db_session
):
    parent_user = create_user("assignments-parent", PASSWORD, UserRole.GUARDIAN)
    guardian = Guardian(
        name="Parent Assign", phone="0780000700", user_id=parent_user.id
    )
    own_student = create_student(db_session, "STU-OWN-ASSIGN")
    other_student = create_student(db_session, "STU-OTHER-ASSIGN")
    db_session.add(guardian)
    db_session.commit()
    db_session.add(
        StudentGuardian(student_id=own_student.id, guardian_id=guardian.id, is_primary=True)
    )
    db_session.commit()

    route = create_route(db_session, "Scoped loop")
    own = create_assignment(client, admin_headers, own_student.id, route.id)
    other = create_assignment(client, admin_headers, other_student.id, route.id)

    guardian_headers = bearer_token(parent_user, PASSWORD)
    listing = client.get("/api/transport-assignments", headers=guardian_headers)
    assert [item["id"] for item in listing.json()["items"]] == [own["id"]]
    assert (
        client.get(
            f"/api/transport-assignments/{own['id']}", headers=guardian_headers
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"/api/transport-assignments/{other['id']}", headers=guardian_headers
        ).status_code
        == 404
    )

    driver_headers = bearer_token(
        create_user("assignments-driver", PASSWORD, UserRole.DRIVER), PASSWORD
    )
    assert client.get("/api/transport-assignments", headers=driver_headers).status_code == 403
    assert client.get("/api/transport-assignments").status_code == 401

    response = client.post(
        "/api/transport-assignments",
        headers=guardian_headers,
        json=assignment_payload(own_student.id, route.id),
    )
    assert response.status_code == 403

    orphan_headers = bearer_token(
        create_user("assignments-orphan", PASSWORD, UserRole.GUARDIAN), PASSWORD
    )
    assert client.get(
        "/api/transport-assignments", headers=orphan_headers
    ).json()["total"] == 0


def test_status_validation_and_assignment_constants(db_session):
    assert [status.value for status in AssignmentStatus] == ["active", "inactive"]
    assert PersonStatus.ACTIVE.value == "active"
    assert UserRole.ADMIN.value == "admin"
