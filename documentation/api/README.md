# API documentation

Interactive Swagger UI: http://127.0.0.1:8000/docs
OpenAPI JSON: http://127.0.0.1:8000/openapi.json

## Implemented in Phase 1

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | API status, app version, phase and SQLite connection check |
| GET | `/api/meta` | Current phase, phase name and module availability for UI placeholders |
| GET | `/health` | Convenience alias (hidden from OpenAPI) |
| GET | `/docs` | Swagger UI |
| GET | `/openapi.json` | OpenAPI schema |

Example response:

```json
{
  "status": "ok",
  "app": "SchoolMove Intelligence API",
  "version": "0.1.0",
  "phase": 1,
  "timestamp": "2026-11-27T12:00:00.000000Z",
  "database": {
    "status": "ok",
    "backend": "sqlite",
    "detail": "connection verified"
  },
  "hardware_connected": false
}
```

Example `/api/meta` response (abbreviated):

```json
{
  "app": "SchoolMove Intelligence API",
  "version": "0.1.0",
  "phase": 2,
  "phase_name": "UI foundation",
  "modules": [
    { "key": "ui", "name": "UI foundation", "phase": 2, "status": "available" },
    { "key": "auth", "name": "Authentication", "phase": 3, "status": "planned" }
  ]
}
```

## Planned in later phases (not implemented)

- `/api/auth/*` — JWT login, logout, current user
- `/api/students`, `/api/guardians`, `/api/drivers`, `/api/buses`, `/api/routes`, `/api/stops`, `/api/trips`
- `/api/events/boarding`, `/api/events/exiting`, `/api/trips/{id}/passengers`
- `/api/devices/gps`, `/api/devices/fingerprint-event`, `/api/devices/heartbeat`, `/api/devices/register`
- `/api/incidents`, `/api/notifications`, `/api/reports/*`

Endpoints will use role-based authorization and device credentials. Sensitive student data must never be exposed to unauthorized roles.
