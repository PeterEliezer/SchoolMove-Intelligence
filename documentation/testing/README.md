# Testing (Phases 1–3)

## Commands

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
.\.venv\Scripts\python.exe -m pytest

cd ..\frontend
npm test
npm run build
```

## Backend coverage

- `GET /api/health` returns HTTP 200 with `status: ok` and SQLite backend details; `/health` alias works.
- `/api/health` is present in the OpenAPI schema and Swagger docs are served at `/docs`.
- Settings default to SQLite.
- `GET /api/meta` reports the current phase and module availability/status.
- Password hashes are bcrypt, salted, never contain the plaintext, and verify correctly.
- JSON and OAuth2 form login issue tokens containing the user id and role.
- Unknown users, wrong passwords and inactive accounts all return the same 401 message.
- `GET /api/auth/me` requires a valid token; malformed, expired, wrong-type and deleted-user tokens are rejected.
- `/api/users` is administrator-only (401 without a token, 403 for driver/guardian); admins can list and create users, duplicates return 409, and created users can sign in.
- `alembic check` reports no schema drift.

Authentication tests override `get_db` with an isolated in-memory SQLite database, so the development `schoolmove.db` is never modified.

## Frontend coverage

- Foundation screen renders connected and error states using a mocked health response.
- Login screen submits credentials, opens the workspace for the returned role (`guardian` → `/parent`), shows a clear 401 message, and displays the backend phase.
- Role layouts render the administrator sidebar and driver/parent bottom navigation.
- Backend-driven placeholder phase text is rendered from a mocked `/api/meta` response.
- Route guard redirects to sign-in when no token is stored or when the token role does not match the workspace.

## Not yet tested (later phases)

Student and guardian management, trip lifecycle, boarding/exiting deduplication, passenger reconciliation, incident reporting, device simulation and hardware integration. Parent data isolation will need specific tests once child/guardian endpoints exist.
