# SchoolMove Intelligence

**Every journey. Every student. Accounted for.**

A unified school transportation management and student safety prototype for private schools in Musanze District, Rwanda. One React frontend, one FastAPI backend, **one SQLite3 database**, and a hardware integration layer prepared for ESP32 devices.

> **Current status: Phase 1 — Project foundation only.**
> The system currently verifies frontend ↔ backend ↔ SQLite communication. Login, dashboards, trips, GPS, notifications and hardware are deliberately **not implemented yet**. See [Phase 1 report](#phase-1-report).

---

## Prerequisites (Windows)

| Tool | Tested version | Purpose |
| --- | --- | --- |
| Python | 3.13.3 (3.11+ recommended) | FastAPI backend |
| Node.js + npm | v22.16.0 / 10.9.2 (Node 20+) | React frontend |
| Git | 2.53 | Version control |

No database server is required — **SQLite3 only**.

---

## Run locally (Step 1 — setup, once)

Open **PowerShell** in the repository root:

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence
.\scripts\setup.ps1
```

If PowerShell blocks scripts, use:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
```

The setup script creates the Python virtual environment, installs backend and frontend dependencies, and applies the Alembic migration.

### Manual alternative (if you prefer separate commands)

Backend:

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
```

Frontend:

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\frontend
npm install
```

---

## Run locally (Step 2 — two terminals)

**Terminal 1 — backend:**

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence
.\scripts\run-backend.ps1
```

Equivalent manual command:

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Terminal 2 — frontend:**

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence
.\scripts\run-frontend.ps1
```

Equivalent manual command:

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\frontend
npm run dev
```

---

## Local addresses

| Address | What it shows |
| --- | --- |
| http://127.0.0.1:5173 | Frontend foundation screen (live API health check) |
| http://127.0.0.1:8000/api/health | Backend + SQLite health JSON |
| http://127.0.0.1:8000/docs | FastAPI Swagger documentation |
| http://127.0.0.1:8000/openapi.json | OpenAPI schema |

The frontend shows **Backend connected** when the health endpoint responds. If the backend is stopped, it shows an error state with a retry button.

---

## Tests

```powershell
# Backend
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
.\.venv\Scripts\python.exe -m pytest

# Frontend
cd C:\Users\LENOVO\SchoolMove_Intelligence\frontend
npm test

# Frontend production build check
npm run build
```

---

## Database

- Engine: **SQLite3 only**, accessed via SQLAlchemy 2.x.
- File: `backend/schoolmove.db` (created by `alembic upgrade head`; ignored by git).
- Migrations: Alembic, `backend/migrations/versions/`.
- Initial revision: `6dda950f1639_initial_schema.py` — creates all 19 schema tables including foreign keys, indexes, uniqueness and check constraints.
- SQLite pragmas: foreign keys ON, WAL journal mode.
- No raw fingerprint images are stored; only sensor template IDs and enrollment metadata.

To inspect the database:

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
.\.venv\Scripts\python.exe -c "import sqlite3; c=sqlite3.connect('schoolmove.db'); print([r[0] for r in c.execute('SELECT name FROM sqlite_master WHERE type=? ORDER BY name', ('table',))])"
```

---

## Configuration

Copy `.env.example` to `.env` in the repository root to override defaults:

```powershell
Copy-Item .env.example .env
```

Defaults:

- `DATABASE_URL` → absolute path to `backend/schoolmove.db`
- `CORS_ORIGINS` → `http://127.0.0.1:5173,http://localhost:5173`
- `SECRET_KEY` → development-only placeholder (JWT is added in Phase 3; replace before any deployment)
- Frontend API base URL → `http://127.0.0.1:8000`; override by copying `frontend/.env.example` to `frontend/.env`

Never commit `.env` files. They are excluded by `.gitignore`.

---

## Project structure

```
SchoolMove_Intelligence/
├── backend/
│   ├── app/
│   │   ├── api/            # health router, later feature routers
│   │   ├── core/           # config, logging
│   │   ├── database/       # Base, engine, session
│   │   ├── models/         # all 19 SQLAlchemy models + shared enums
│   │   ├── schemas/        # Pydantic response schemas
│   │   └── tests/          # pytest smoke tests
│   ├── migrations/         # Alembic environment + revisions
│   ├── alembic.ini
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/, layouts/, pages/, features/, hooks/
│   │   ├── services/api.ts # Axios API client
│   │   ├── types/          # shared TypeScript types
│   │   └── test/           # Vitest setup
│   └── ...
├── hardware/               # ESP32 / fingerprint / GPS / simulator notes
├── documentation/          # architecture, API, hardware, testing docs
├── scripts/                # Windows setup and run scripts
└── .env.example
```

---

## Phase 1 report

**Files created**
- Backend: `app/main.py`, `app/core/{config,logging}.py`, `app/database/{base,session}.py`, 11 model files, health router/schema, Alembic config + generated initial migration, pytest config and tests, `requirements.txt`.
- Frontend: Vite + React + TypeScript + Tailwind v4 configuration, Axios client, foundation screen, Vitest tests.
- Root: `README.md`, `.gitignore`, `.env.example`, Windows scripts, documentation and hardware placeholder docs.

**Files modified**
- None (new project). The pre-existing unrelated `C:\Users\LENOVO\backend` Django folder was inspected and left untouched.

**Functionality implemented**
- Shared FastAPI app with CORS, structured logging, OpenAPI/Swagger docs.
- SQLite engine with foreign-key enforcement and WAL mode; request-scoped sessions.
- Complete relational schema from the blueprint (19 tables) with indexes, uniqueness and constraints.
- Alembic initial migration applied successfully.
- `GET /api/health` and `GET /health` performing a real `SELECT 1` database check.
- Frontend foundation screen with live API call, loading/success/error states and retry.

**Tests performed**
- `pytest`: 5 passed.
- `npm test` (Vitest): 2 passed.
- `npm run build`: TypeScript + Vite production build succeeded.
- `alembic upgrade head`: applied; SQLite contains 19 tables (18 domain tables + `alembic_version`).

**Remaining issues / honest limitations**
- No authentication yet — all business endpoints are still to be built (Phase 3).
- Hardware is **not connected**; `hardware_connected` is always `false`.
- No demo data, maps, role interfaces, incidents, notifications or reports yet.
- Starlette emits a deprecation warning recommending `httpx2` for its test client; tests pass and this is non-blocking.

**Next phase**
- Phase 2: design system, reusable components, navigation, login screen shell, admin/driver/parent layouts.

---

## Licence / safety note

Prototype software. Do not use real children's biometric data. Hardware enrollment must use test data and consenting volunteers until appropriate legal, privacy, consent and security safeguards are in place.
