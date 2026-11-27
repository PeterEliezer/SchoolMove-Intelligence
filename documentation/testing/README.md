# Testing (Phase 1)

## Commands

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
.\.venv\Scripts\python.exe -m pytest

cd ..\frontend
npm test
npm run build
```

## Backend coverage (Phase 1)

- `GET /api/health` returns HTTP 200 with `status: ok` and SQLite backend details.
- `GET /health` alias works.
- `/api/health` is present in the OpenAPI schema.
- Swagger docs are served at `/docs`.
- Settings default to SQLite.

## Frontend coverage (Phase 1)

- Foundation screen renders the connected state using a mocked health response.
- Foundation screen renders the error state when the API call rejects.

## Not yet tested (later phases)

Authentication and role isolation (especially parent isolation), trip lifecycle, boarding/exiting deduplication, passenger reconciliation, incident reporting, device simulation and hardware integration.
