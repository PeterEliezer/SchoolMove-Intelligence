# Testing (Phase 1)

## Commands

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
.\.venv\Scripts\python.exe -m pytest

cd ..\frontend
npm test
npm run build
```

## Backend coverage (Phases 1–2)

- `GET /api/health` returns HTTP 200 with `status: ok` and SQLite backend details.
- `GET /health` alias works.
- `/api/health` is present in the OpenAPI schema.
- Swagger docs are served at `/docs`.
- Settings default to SQLite.
- `GET /api/meta` reports phase 2 and module availability/status.
- `alembic check` reports no schema drift.

## Frontend coverage (Phases 1–2)

- Foundation screen renders connected and error states using a mocked health response.
- Login preview navigates to the selected role workspace and shows an error when no role is chosen.
- Backend phase is displayed from the mocked `/api/meta` response.
- Administrator sidebar and backend-driven placeholder phase are rendered.
- Driver and parent bottom navigation and home states are rendered.
- Role guard redirects unauthenticated preview users to the login screen.

## Not yet tested (later phases)

Real authentication and authorization (especially parent isolation), trip lifecycle, boarding/exiting deduplication, passenger reconciliation, incident reporting, device simulation and hardware integration.
