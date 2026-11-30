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
| GET | `/api/students` | admin or guardian | Paginated student list, scoped by role (`q`, `status`, `limit`, `offset`) |
| POST | `/api/students` | admin | Register a student |
| GET | `/api/students/{id}` | admin or guardian | Student details (guardians see only linked children) |
| PATCH | `/api/students/{id}` | admin | Update a student |
| DELETE | `/api/students/{id}` | admin | Delete an unreferenced student |
| GET | `/api/students/{id}/guardians` | admin or guardian | Guardians linked to a student |
| POST | `/api/students/{id}/guardians` | admin | Link a guardian (`guardian_id`, `relationship_label`, `is_primary`) |
| DELETE | `/api/students/{id}/guardians/{guardian_id}` | admin | Unlink a guardian |
| GET | `/api/guardians/me` | guardian | Own guardian profile with linked children (404 if none linked) |
| GET | `/api/guardians` | admin | Paginated guardian list (`q`, `limit`, `offset`) |
| POST | `/api/guardians` | admin | Register a guardian |
| GET | `/api/guardians/{id}` | admin | Guardian details |
| PATCH | `/api/guardians/{id}` | admin | Update a guardian |
| DELETE | `/api/guardians/{id}` | admin | Delete an unreferenced guardian |
| GET | `/health` | public | Convenience alias (hidden from OpenAPI) |
| GET | `/docs` | public | Swagger UI |
| GET | `/openapi.json` | public | OpenAPI schema |

Example health response:

```json
{
  "status": "ok",
  "app": "SchoolMove Intelligence API",
  "version": "0.1.0",
  "phase": 4,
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
| `admin` | `/admin` | all administrator modules, `/api/users`, all student/guardian reads and writes |
| `driver` | `/driver` | driver workspace; no student/guardian business data access yet (403) |
| `guardian` | `/parent` | own profile via `/api/guardians/me` and only linked children via `/api/students` |

A guardian without a `guardians` row whose `user_id` matches the account sees an empty student list. A driver receives HTTP 403 with `detail: "This role cannot access student or guardian records"`. Requests without a token receive HTTP 401.

## Students and guardians (Phase 4)

Create a student:

```http
POST /api/students
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "student_code": "stu-001", "first_name": "Aline", "last_name": "Uwimana", "class_name": "P4", "date_of_birth": "2016-05-12" }
```

`student_code` is trimmed and upper-cased (`STU-001`), must be unique (409 on conflict), and future birth dates are rejected (422). A successful response includes `id`, `status` (`active` by default), `created_at` and an empty `guardians` list.

Link a guardian:

```http
POST /api/students/1/guardians
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "guardian_id": 1, "relationship_label": "mother", "is_primary": true }
```

Setting `is_primary` clears the primary flag on the student's other links. Creating the same link twice returns 409.

List response shape (students and guardians are analogous):

```json
{ "items": [], "total": 0, "limit": 50, "offset": 0 }
```

Each student response includes its guardian links; each guardian response includes linked student summaries. Deleting a record referenced by fingerprints, trips or events returns 409 rather than breaking referential integrity.

## Planned in later phases (not implemented)

- `/api/drivers`, `/api/buses`, `/api/routes`, `/api/stops`, `/api/trips`
- `/api/events/boarding`, `/api/events/exiting`, `/api/trips/{id}/passengers`
- `/api/devices/gps`, `/api/devices/fingerprint-event`, `/api/devices/heartbeat`, `/api/devices/register`
- `/api/incidents`, `/api/notifications`, `/api/reports/*`
- refresh tokens, logout/revocation and password reset

Future endpoints will use the same role-based dependencies and device credentials. Sensitive student data must never be exposed to unauthorized roles.
