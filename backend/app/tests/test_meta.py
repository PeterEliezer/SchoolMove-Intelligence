"""Tests for backend-driven module availability."""

from app.core.version import CURRENT_PHASE


def test_meta_reports_current_phase_and_modules(client):
    response = client.get("/api/meta")
    assert response.status_code == 200

    body = response.json()
    assert body["phase"] == CURRENT_PHASE
    assert body["phase_name"] == "UI foundation"
    modules = {module["key"]: module for module in body["modules"]}
    assert modules["ui"]["status"] == "available"
    assert modules["auth"]["status"] == "planned"
    assert modules["auth"]["phase"] == 3
    assert len(body["modules"]) >= 18
