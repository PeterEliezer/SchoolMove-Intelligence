"""Smoke tests for the API foundation."""

from app.core.config import get_settings


def test_api_health_reports_sqlite_ok(client):
    response = client.get("/api/health")
    assert response.status_code == 200

    body = response.json()
    assert body["status"] == "ok"
    assert body["version"] == get_settings().version
    assert "phase" not in body
    assert body["hardware_connected"] is False
    assert body["devices_online"] == 0
    assert body["database"]["status"] == "ok"
    assert body["database"]["backend"] == "sqlite"
    assert body["database"]["detail"] == "connection verified"


def test_root_health_alias(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_openapi_includes_health_endpoint(client):
    response = client.get("/openapi.json")
    assert response.status_code == 200
    assert "/api/health" in response.json()["paths"]


def test_docs_are_available(client):
    assert client.get("/docs").status_code == 200


def test_config_defaults_to_sqlite():
    settings = get_settings()
    assert settings.is_sqlite is True
    assert "schoolmove.db" in settings.database_url
