"""Tests for backend-driven module availability."""

from app.core.version import CURRENT_PHASE


def test_meta_reports_current_phase_and_modules(client):
    response = client.get("/api/meta")
    assert response.status_code == 200

    body = response.json()
    assert body["phase"] == CURRENT_PHASE
    assert body["phase_name"] == "Safety centre, inspections and guardian notifications"
    modules = {module["key"]: module for module in body["modules"]}
    assert modules["ui"]["status"] == "available"
    assert modules["auth"]["status"] == "available"
    assert modules["students"]["status"] == "available"
    assert modules["guardians"]["status"] == "available"
    assert modules["fleet"]["status"] == "available"
    assert modules["drivers"]["status"] == "available"
    assert modules["routes"]["status"] == "available"
    assert modules["assignments"]["status"] == "available"
    assert modules["trips"]["status"] == "available"
    assert modules["fingerprint"]["status"] == "available"
    assert modules["boarding"]["status"] == "available"
    assert modules["gps"]["status"] == "available"
    assert modules["notifications"]["status"] == "available"
    assert modules["safety"]["status"] == "available"
    assert modules["parent"]["status"] == "available"
    assert modules["driver"]["status"] == "available"
    assert modules["reports"]["status"] == "planned"
    assert len(body["modules"]) >= 19
