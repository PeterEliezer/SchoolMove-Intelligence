# API documentation

Interactive Swagger UI: http://127.0.0.1:8000/docs
OpenAPI JSON: http://127.0.0.1:8000/openapi.json

## Implemented endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | public | API status, app version, phase and SQLite connection check |
| GET | `/api/meta` | public | Current phase, phase name and module availability for UI placeholders |
| POST | `/api/auth/login` | public | JSON username/password → signed JWT and user |
| POST | `/api/auth/token` | public | OAuth2 password grant (used by Swagger Authorize and form clients) |
| GET | `/api/auth/me` | bearer | Current authenticated user |
| GET | `/api/users` | admin | List users (never includes password hashes) |
| POST | `/api/users` | admin | Create a user with a hashed password |
| GET | `/health` | public | Convenience alias (hidden from OpenAPI) |
| GET | `/docs` | public | Swagger UI |
| GET | `/openapi.json` | public | OpenAPI schema |

Example health response:

```json
{
  "status": "ok",
  "app": "SchoolMove Intelligence API",
  "version": "0.1.0",
  "phase": 3,
  "timestamp": "2026-11-30T12:00:00.000000Z",
  "database": {
    "status": "ok",
    "backend": "sqlite",
    "detail": "connection verified"
  },
  "hardware_connected": false
}
```

## Authentication

Sign in with JSON:

```http
POST /api/auth/login
Content-Type: application/json

{ "username": "admin", "password": "admin123" }
```

Response:

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "expires_in": 3600,
  "user": {
    "id": 1,
    "username": "admin",
    "email": "admin@schoolmove.local",
    "role": "admin",
    "is_active": true
  }
}
```

Send the token on protected requests:

```http
Authorization: Bearer <access_token>
```

Tokens are HS256 JWTs signed with `SECRET_KEY`, contain `sub` (user id), `role`, `iss`, `iat`, `exp` and `type` claims, and expire after `ACCESS_TOKEN_EXPIRE_MINUTES` (default 60). Invalid, expired, wrong-issuer or wrong-type tokens return HTTP 401 with `WWW-Authenticate: Bearer`. Requests from disabled users return 403. Role violations return 403 with `detail: "Insufficient role permissions"`.

To use Swagger's **Authorize** button, call `POST /api/auth/token` with form fields `username` and `password` (and optionally `scope`), then paste the returned token.

## Role model

| Backend role | Frontend workspace | Access |
| --- | --- | --- |
| `admin` | `/admin` | all administrator modules and `/api/users` |
| `driver` | `/driver` | driver workspace (data endpoints planned) |
| `guardian` | `/parent` | parent workspace (data endpoints planned) |

## Planned in later phases (not implemented)

- `/api/students`, `/api/guardians`, `/api/drivers`, `/api/buses`, `/api/routes`, `/api/stops`, `/api/trips`
- `/api/events/boarding`, `/api/events/exiting`, `/api/trips/{id}/passengers`
- `/api/devices/gps`, `/api/devices/fingerprint-event`, `/api/devices/heartbeat`, `/api/devices/register`
- `/api/incidents`, `/api/notifications`, `/api/reports/*`
- refresh tokens, logout/revocation and password reset

Future endpoints will use the same role-based dependencies and device credentials. Sensitive student data must never be exposed to unauthorized roles.
