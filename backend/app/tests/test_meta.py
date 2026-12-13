"""Tests for backend-driven module availability."""

from app.core.config import get_settings


def test_meta_reports_version_and_modules(client):
    response = client.get("/api/meta")
    assert response.status_code == 200

    body = response.json()
    assert body["version"] == get_settings().version
    assert "phase" not in body
    assert "phase_name" not in body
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
    assert modules["reports"]["status"] == "available"
    assert modules["hardware"]["status"] == "available"
    assert all("phase" not in module for module in modules.values())
    assert len(body["modules"]) >= 19
