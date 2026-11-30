"""Tests for driver management, validation and role-scoped reads."""

from datetime import date, datetime, timedelta

import pytest

from app.models.bus import Bus, BusDriverAssignment
from app.models.common import AssignmentStatus, TripStatus, UserRole
from app.models.route import Route
from app.models.trip import Trip

PASSWORD = "test-password-123"


@pytest.fixture()
def admin_headers(create_user, bearer_token):
    return bearer_token(create_user("drivers-admin", PASSWORD, UserRole.ADMIN), PASSWORD)


def driver_payload(user_id: int, code: str = "DRV-001", **overrides):
    payload = {"user_id": user_id, "driver_code": code, "phone": "0780000001"}
    payload.update(overrides)
    return payload


def driver_user(create_user, username="driver-account", role=UserRole.DRIVER):
    return create_user(username, PASSWORD, role)


def create_driver(client, headers, user_id, code="DRV-001", **overrides):
    response = client.post(
        "/api/drivers", headers=headers, json=driver_payload(user_id, code, **overrides)
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_admin_can_create_list_and_read_drivers(client, admin_headers, create_user):
    user = driver_user(create_user)
    created = create_driver(client, admin_headers, user.id)

    assert created["driver_code"] == "DRV-001"
    assert created["status"] == "active"
    assert created["username"] == user.username
    assert created["buses"] == []

    listing = client.get("/api/drivers", headers=admin_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == created["id"]

    detail = client.get(f"/api/drivers/{created['id']}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["phone"] == "0780000001"


def test_driver_account_validation_and_unique_codes(client, admin_headers, create_user):
    user = driver_user(create_user)
    guardian = driver_user(create_user, "not-a-driver", UserRole.GUARDIAN)

    wrong_role = client.post(
        "/api/drivers", headers=admin_headers, json=driver_payload(guardian.id, "DRV-010")
    )
    assert wrong_role.status_code == 422

    missing = client.post(
        "/api/drivers", headers=admin_headers, json=driver_payload(999999, "DRV-011")
    )
    assert missing.status_code == 422

    create_driver(client, admin_headers, user.id, "drv-002")
    duplicate_code = client.post(
        "/api/drivers", headers=admin_headers, json=driver_payload(user.id, "DRV-002")
    )
    assert duplicate_code.status_code == 409

    second_user = driver_user(create_user, "second-driver")
    duplicate_link = client.post(
        "/api/drivers", headers=admin_headers, json=driver_payload(second_user.id, "DRV-003")
    )
    assert duplicate_link.status_code == 201
    relink = client.post(
        "/api/drivers", headers=admin_headers, json=driver_payload(second_user.id, "DRV-004")
    )
    assert relink.status_code == 409


def test_update_search_status_filter_and_pagination(client, admin_headers, create_user):
    first_user = driver_user(create_user)
    second_user = driver_user(create_user, "driver-two")
    first = create_driver(client, admin_headers, first_user.id)
    second = create_driver(client, admin_headers, second_user.id, "DRV-002", phone="0780000002")

    updated = client.patch(
        f"/api/drivers/{first['id']}",
        headers=admin_headers,
        json={"phone": "0780000099", "status": "inactive"},
    )
    assert updated.status_code == 200
    assert updated.json()["phone"] == "0780000099"

    search = client.get("/api/drivers", headers=admin_headers, params={"q": "DRV-002"})
    assert [item["id"] for item in search.json()["items"]] == [second["id"]]

    filtered = client.get("/api/drivers", headers=admin_headers, params={"status": "inactive"})
    assert [item["id"] for item in filtered.json()["items"]] == [first["id"]]

    paged = client.get(
        "/api/drivers", headers=admin_headers, params={"limit": 1, "offset": 1}
    )
    assert paged.json()["total"] == 2
    assert len(paged.json()["items"]) == 1


def test_driver_can_read_own_profile_and_buses(client, create_user, bearer_token, db_session):
    user = driver_user(create_user, "me-driver")
    admin = bearer_token(create_user("me-admin", PASSWORD, UserRole.ADMIN), PASSWORD)
    driver = create_driver(client, admin, user.id)
    other_user = driver_user(create_user, "other-driver")
    other = create_driver(client, admin, other_user.id, "DRV-099")

    bus = Bus(registration_number="BUS-DRV", capacity=30)
    db_session.add(bus)
    db_session.commit()
    db_session.add(
        BusDriverAssignment(
            bus_id=bus.id,
            driver_id=driver["id"],
            effective_date=date.today(),
            status=AssignmentStatus.ACTIVE,
        )
    )
    db_session.commit()

    headers = bearer_token(user, PASSWORD)
    mine = client.get("/api/drivers/me", headers=headers)
    assert mine.status_code == 200
    assert mine.json()["id"] == driver["id"]
    assert mine.json()["buses"][0]["registration_number"] == "BUS-DRV"

    assert client.get(f"/api/drivers/{driver['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/drivers/{other['id']}", headers=headers).status_code == 404
    assert client.get("/api/drivers", headers=headers).json()["total"] == 1


def test_guardians_cannot_read_driver_records(client, create_user, bearer_token, admin_headers):
    guardian_headers = bearer_token(
        driver_user(create_user, "driver-records-parent", UserRole.GUARDIAN), PASSWORD
    )
    assert client.get("/api/drivers", headers=guardian_headers).status_code == 403
    assert client.get("/api/drivers/me", headers=guardian_headers).status_code == 403
    assert client.get("/api/drivers/me", headers=admin_headers).status_code == 404
    assert client.get("/api/drivers").status_code == 401


def test_admin_can_delete_driver_but_not_one_used_by_a_trip(
    client, create_user, bearer_token, admin_headers, db_session
):
    user = driver_user(create_user, "delete-driver")
    driver = create_driver(client, admin_headers, user.id)
    assert client.delete(f"/api/drivers/{driver['id']}", headers=admin_headers).status_code == 204
    assert client.delete(f"/api/drivers/{driver['id']}", headers=admin_headers).status_code == 404

    busy_user = driver_user(create_user, "busy-driver")
    busy = create_driver(client, admin_headers, busy_user.id, "DRV-777")
    bus = Bus(registration_number="BUS-TRIP-DRV", capacity=30)
    route = Route(name="Driver trip route")
    db_session.add_all([bus, route])
    db_session.commit()
    db_session.add(
        Trip(
            route_id=route.id,
            bus_id=bus.id,
            driver_id=busy["id"],
            scheduled_start=datetime.now() + timedelta(days=1),
            status=TripStatus.SCHEDULED,
        )
    )
    db_session.commit()

    blocked = client.delete(f"/api/drivers/{busy['id']}", headers=admin_headers)
    assert blocked.status_code == 409
