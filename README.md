# SchoolMove Intelligence

**Every journey. Every student. Accounted for.**

A unified school transportation management and student safety prototype for private schools in Musanze District, Rwanda. One React frontend, one FastAPI backend, **one SQLite3 database**, and a hardware integration layer prepared for ESP32 devices.

> **Current status: Phase 10 — GPS positions and live fleet map.**
> The system has real JWT login with bcrypt hashing and role-based access control, live student/guardian records, bus/driver/route management, student transport assignments, scheduled trips with a guarded start → complete lifecycle, fingerprint template enrolment metadata, boarding/exiting events reconciled against each trip's passenger manifest, and GPS position ingestion with a live fleet map. Every GPS position is explicitly labelled by source (`device`, `simulation`, `manual`); because no GPS hardware is connected, map data is manual or simulated and the UI reports **DEMO MODE** honestly. Drivers manage only their own trips and record events/positions for their own buses or trips; guardians see only buses, trips and events linked to their children. Authenticated device GPS ingestion, notifications, reports and hardware integration remain **not implemented yet**. See [Phase 10 report](#phase-10-report).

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

## Seed local demo users (once)

The database starts with no users. Create the development accounts from the backend folder:

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
.\.venv\Scripts\python.exe scripts\seed_demo_users.py
```

| Username | Password | Role | Workspace |
| --- | --- | --- | --- |
| `admin` | `admin123` | administrator | `/admin` |
| `driver` | `driver123` | driver | `/driver` |
| `parent` | `parent123` | guardian | `/parent` |

The script never overwrites an existing username. These accounts are for local prototyping only — do not use them in any real deployment. Additional users can be created by an administrator via `POST /api/users`.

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
| http://127.0.0.1:8000/api/meta | Current phase and module availability |
| `POST http://127.0.0.1:8000/api/auth/login` | JSON username/password → JWT + user |
| `GET http://127.0.0.1:8000/api/auth/me` | Current user (requires `Authorization: Bearer …`) |
| `GET/POST http://127.0.0.1:8000/api/students` | Role-scoped student list / admin create |
| `GET/POST http://127.0.0.1:8000/api/guardians` | Guardian list / admin create |
| `GET/POST http://127.0.0.1:8000/api/transport-assignments` | Role-scoped assignment list / admin create |
| `GET/POST http://127.0.0.1:8000/api/fingerprint-enrollments` | Role-scoped enrolment metadata / admin create |
| `GET http://127.0.0.1:8000/api/boarding-events` | Role-scoped boarding/exiting event list |
| `POST http://127.0.0.1:8000/api/events/boarding` | Record a boarding event (admin or assigned driver) |
| `POST http://127.0.0.1:8000/api/events/exiting` | Record an exiting event (admin or assigned driver) |
| `GET http://127.0.0.1:8000/api/trips/{id}/passengers` | Trip passenger manifest with boarded/exited reconciliation |
| `GET/POST http://127.0.0.1:8000/api/gps-positions` | Role-scoped GPS position history / record a position |
| `GET http://127.0.0.1:8000/api/gps-positions/latest` | Latest GPS position per visible bus |
| `GET http://127.0.0.1:8000/api/trips/{id}/track` | Ordered GPS track for a trip (scoped by role) |
| `GET/POST http://127.0.0.1:8000/api/buses` | Role-scoped bus list / admin create |
| `GET/POST http://127.0.0.1:8000/api/drivers` | Role-scoped driver list / admin create |
| `GET/POST http://127.0.0.1:8000/api/routes` | Role-scoped route list / admin create |
| http://127.0.0.1:8000/docs | FastAPI Swagger documentation |
| http://127.0.0.1:8000/openapi.json | OpenAPI schema |

The frontend shows **Backend connected** when the health endpoint responds. If the backend is stopped, it shows an error state with a retry button.

## Sign in (Phase 3)

Open http://127.0.0.1:5173 and choose **Sign in to workspace**. Enter one of the seeded demo credentials (also listed on the login screen). The frontend sends them to `POST /api/auth/login`; the backend checks the bcrypt hash and returns a signed HS256 JWT. The token is kept in `sessionStorage` and attached to every API request as `Authorization: Bearer …`. The frontend calls `GET /api/auth/me` on page load to restore the session, and the route guard redirects to sign-in when the token is missing, invalid or does not match the workspace role. `guardian` accounts use the `/parent` workspace.

Passwords are never stored in plain text, and user responses never include password hashes. Business endpoints use FastAPI dependencies to require an authenticated user and, where appropriate, the `admin` role. Signing out removes the token from browser storage; there is no server-side token revocation yet.

Placeholder modules still show the phase reported by `GET /api/meta`, so availability text comes from the backend rather than being hardcoded in the frontend.

## Student and guardian data (Phase 4)

Sign in as `admin` to open **Students** and **Guardians**. You can register, edit, search, filter and delete records, and link guardians to students (including a primary-guardian marker). The parent workspace shows only children linked to that account — the API enforces this, not just the UI. Drivers have no access to these business records yet.

Example API calls (bearer token required):

```powershell
# Create a student
curl -X POST http://127.0.0.1:8000/api/students -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"student_code":"STU-001","first_name":"Aline","last_name":"Uwimana","class_name":"P4"}'

# Link a guardian to that student
curl -X POST http://127.0.0.1:8000/api/students/1/guardians -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"guardian_id":1,"relationship_label":"mother","is_primary":true}'

# Guardian session: own profile and linked children only
curl http://127.0.0.1:8000/api/guardians/me -H "Authorization: Bearer $PARENT_TOKEN"
curl http://127.0.0.1:8000/api/students -H "Authorization: Bearer $PARENT_TOKEN"
```

Student codes are normalised to upper case and must be unique. Future-dated births are rejected. Deleting a record referenced by trips or events returns HTTP 409 with an explanatory message. To make a seeded `parent` user see a child, create a guardian with `user_id` set to that user's id and link it to the student.

## Bus, driver and route data (Phase 5)

Sign in as `admin` to open **Fleet**, **Drivers** and **Routes**. You can register buses, link driver accounts to buses with an effective date, manage driver profiles and build ordered route stops. The driver workspace shows only buses assigned to that account; the parent workspace will see only buses and routes used by their children once student transport assignments exist. Drivers cannot read people records or other drivers, and guardians cannot read driver records.

```powershell
# Register a bus and assign a driver
curl -X POST http://127.0.0.1:8000/api/buses -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"registration_number":"bus-001","name":"Blue bus","capacity":40,"device_id":"esp32-001"}'
curl -X POST http://127.0.0.1:8000/api/buses/1/drivers -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"driver_id":1,"effective_date":"2026-11-30"}'

# Create a route and its first stop
curl -X POST http://127.0.0.1:8000/api/routes -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"name":"Musanze loop","description":"Town circuit"}'
curl -X POST http://127.0.0.1:8000/api/routes/1/stops -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"name":"School gate","latitude":-1.503,"longitude":29.65,"sequence_number":1}'
```

A driver profile needs a user account with the `driver` role; each user can have only one driver profile. Registration numbers, device IDs, driver codes and route names must be unique (HTTP 409 on conflict). Bus capacity and stop coordinates are validated (HTTP 422). Deleting a bus, driver or route used by a trip, or a stop used by a student transport assignment, returns HTTP 409.

## Student transport assignments (Phase 6)

Sign in as `admin` to open **Assignments**. You can map a student to a route, optionally choose a bus and pickup/dropoff stops, set an effective date and mark the assignment active or inactive. The parent workspace now shows each linked child's route, bus and stop details. Drivers cannot read assignments; guardians see only rows for their own children.

```powershell
# Assign a student to a route and bus with two stops
curl -X POST http://127.0.0.1:8000/api/transport-assignments -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"student_id":1,"route_id":1,"bus_id":1,"pickup_stop_id":1,"dropoff_stop_id":2,"effective_date":"2026-11-30"}'

# Guardian session: assignments for linked children only
curl http://127.0.0.1:8000/api/transport-assignments -H "Authorization: Bearer $PARENT_TOKEN"
```

Referenced students, routes, buses and stops must exist, both stops must belong to the chosen route (HTTP 422), and only one active assignment is allowed per student/route/date (HTTP 409). Changing the route requires stops from that route. Assignment changes immediately update route student counts and guardian-visible buses/routes.

## Trip scheduling and lifecycle (Phase 7)

Sign in as `admin` to open **Trips** and schedule a route, bus, driver, trip type and departure time. The admin list supports search plus status/type filters and can reschedule or reassign a trip. Start, complete, delay and cancel are separate lifecycle actions; cancel and delete require confirmation.

```powershell
# Schedule a morning trip
curl -X POST http://127.0.0.1:8000/api/trips -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"route_id":1,"bus_id":1,"driver_id":1,"trip_type":"morning","scheduled_start":"2026-12-20T10:30:00"}'

# Driver starts and completes their own trip
curl -X POST http://127.0.0.1:8000/api/trips/1/start -H "Authorization: Bearer $DRIVER_TOKEN"
curl -X POST http://127.0.0.1:8000/api/trips/1/complete -H "Authorization: Bearer $DRIVER_TOKEN"
```

Only `scheduled` or `delayed` trips can start; only `active` trips can complete; delay applies to `scheduled` trips; cancel applies to `scheduled` or `delayed` trips. Starting a trip sets `actual_start` and rejects the action with HTTP 409 if the same bus or driver already has another active trip. Admins see all trips, drivers see only their assigned trips, and guardians see only trips on routes used by active assignments for their linked children.

## Fingerprint enrolment metadata (Phase 8)

Sign in as `admin` to open **Fingerprint**. You can record a student's sensor template ID, optional device ID and status, then edit or remove it. The AS608 sensor performs matching on the device; the backend never accepts or stores raw fingerprint images or template data — only the matched template ID and enrolment metadata. Guardians see the enrolment metadata for their linked children inside the parent **Children** cards. Drivers receive HTTP 403.

```powershell
# Enrol a sensor template (pending until confirmed by the device flow)
curl -X POST http://127.0.0.1:8000/api/fingerprint-enrollments -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"student_id":1,"sensor_template_id":"TPL-001","sensor_device_id":"DEV-01","status":"pending"}'

# Confirm the template
curl -X PATCH http://127.0.0.1:8000/api/fingerprint-enrollments/1 -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"status":"enrolled"}'

# Guardian session: only linked children's enrolments
curl http://127.0.0.1:8000/api/fingerprint-enrollments -H "Authorization: Bearer $PARENT_TOKEN"
```

A template ID is unique per device (HTTP 409 on duplicates, including a missing device ID), and `student_id` must reference an existing student (HTTP 422). Moving to `pending` clears both timestamps, `enrolled` sets `enrolled_at` once and clears `disabled_at`, and `disabled` sets `disabled_at` without losing the original enrolment time. Deleting a student with enrolment metadata returns HTTP 409 until the enrolments are removed.

## Boarding and exiting events (Phase 9)

Sign in as `admin` to open **Boarding** to record boarding/exiting events, search and filter them, and mark an event corrected or void. The driver **Passengers** tab loads the manifest for the driver's active trip and records Board/Exit actions per student. A trip's manifest combines the active route assignments with the latest non-void event for each student.

```powershell
# Record a manual boarding event (the trip supplies the bus)
curl -X POST http://127.0.0.1:8000/api/events/boarding -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"student_id":1,"trip_id":1,"verification_method":"manual","latitude":-1.503,"longitude":29.65}'

# Record a fingerprint-verified event; the device must already have an enrolled template
curl -X POST http://127.0.0.1:8000/api/events/exiting -H "Authorization: Bearer $DRIVER_TOKEN" -H "Content-Type: application/json" -d '{"student_id":1,"trip_id":1,"verification_method":"fingerprint","device_id":"DEV-01"}'

# Trip passenger manifest
curl http://127.0.0.1:8000/api/trips/1/passengers -H "Authorization: Bearer $TOKEN"
```

Events can only be recorded on an `active` trip, the student must have an active assignment on the trip's route and bus (HTTP 422), and a student cannot board twice or exit before boarding on the same trip (HTTP 409). Fingerprint verification requires an `enrolled` template for the student and, when supplied, that device (HTTP 422); raw fingerprint images or template data are never accepted. Corrections keep the student, trip and event type immutable, and the `status` field moves between `recorded`, `corrected` and `void`. A voided boarding cannot leave an active exiting event behind. Admins see all events, drivers see only their own trips' events, and guardians see only events for their linked children (reads only; writes return HTTP 403).

## GPS positions and live fleet map (Phase 10)

Sign in as `admin` to open **Live fleet map**. The page shows the latest reported position for each visible bus on a Leaflet/OpenStreetMap map, refreshes every 30 seconds, and lets admins record a manual or simulated position. Every position is labelled with its `source` and the screen clearly states **DEMO MODE — No GPS hardware is connected**.

```powershell
# Record a manual or simulated position
curl -X POST http://127.0.0.1:8000/api/gps-positions -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"bus_id":1,"trip_id":1,"latitude":-1.503,"longitude":29.65,"source":"simulation"}'

# Latest position per visible bus
curl http://127.0.0.1:8000/api/gps-positions/latest -H "Authorization: Bearer $TOKEN"

# Ordered trip track
curl http://127.0.0.1:8000/api/trips/1/track -H "Authorization: Bearer $TOKEN"
```

`source` must be `device`, `simulation` or `manual` (defaults to `manual` for API writes). `trip_id` is optional but must belong to the selected bus (HTTP 422), coordinates are range-checked, accuracy cannot be negative, and future `recorded_at` values beyond 5 minutes are rejected. Admins see all positions; drivers see and write positions only for buses assigned to them or their trips; guardians read only positions for buses linked to their children's active assignments. Authenticated device ingestion (`POST /api/devices/gps`) remains deferred to the hardware phase.

## Interface theme and motion

The interface ships with a light/dark theme switch and a shared motion system.

- **Where the switch lives:** administrator sidebar and header, driver/parent mobile header, login screen and the public foundation page. It is an accessible `role="switch"` control with `aria-checked`, a visible focus ring and keyboard support.
- **Preference and first paint:** the choice is saved under `schoolmove.theme` in `localStorage`. An inline script in `frontend/index.html` applies it before React renders, so a saved dark theme never flashes light. With no saved choice the app follows `prefers-color-scheme`.
- **Design tokens:** `frontend/src/index.css` defines the light palette on `:root` and overrides the same tokens under `[data-theme="dark"]`, including surfaces, borders, text, shadows and Leaflet map controls. Existing utility classes are bridged so every screen adopts the theme consistently.
- **Motion:** page transitions on route change, a sliding theme knob, a cross-fade while switching themes, animated navigation drawer and toast, hover/active feedback on buttons and nav items, and a moving active-tab indicator. All motion collapses to near-zero duration under `prefers-reduced-motion: reduce`.
- **Tests:** `frontend/src/features/theme/ThemeContext.test.tsx` covers toggling, accessibility state, persistence and restoring a stored dark preference.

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
- `SECRET_KEY` → development-only signing key for JWTs (must be replaced with a long random value before any deployment; changing it invalidates existing tokens)
- `ACCESS_TOKEN_EXPIRE_MINUTES` → access token lifetime, default 60
- Frontend API base URL → `http://127.0.0.1:8000`; override by copying `frontend/.env.example` to `frontend/.env`

Never commit `.env` files. They are excluded by `.gitignore`.

---

## Project structure

```
SchoolMove_Intelligence/
├── backend/
│   ├── app/
│   │   ├── api/            # health, meta, auth, people, assignments, fleet, trips, fingerprint and boarding routers
│   │   ├── core/           # config, logging, JWT/password security, auth dependencies
│   │   ├── database/       # Base, engine, session
│   │   ├── models/         # all 19 SQLAlchemy models + shared enums
│   │   ├── schemas/        # Pydantic response/request schemas (auth, people, assignments, fleet, trips, fingerprints, boarding)
│   │   ├── services/       # response-flattening helpers (people, assignments, fleet, trips, fingerprints, boarding)
│   │   └── tests/          # pytest API, authentication, people, assignment, fleet, trip, fingerprint and boarding tests
│   ├── migrations/         # Alembic environment + revisions
│   ├── scripts/            # demo user seeding script
│   ├── alembic.ini
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/, layouts/, pages/, features/, hooks/
│   │   ├── services/       # Axios client, auth, token storage, people, assignment, fleet, trip, fingerprint and boarding API calls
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
- Phase 2 — completed; see report below.

---

## Phase 2 report

**Files created**
- Frontend: `src/components/{AppLogo,DemoBanner}.tsx`, `src/components/ui/*` (Button, Card, Badge, Field, EmptyState, PageHeader, Spinner, Toast), `src/config/navigation.ts`, `src/features/auth/{AuthPreviewContext,RoleGuard}.tsx`, `src/hooks/useMeta.ts`, `src/services/meta.ts`, `src/types/meta.ts`, `src/layouts/{AdminLayout,MobileLayout}.tsx`, `src/pages/{FoundationPage,LoginPage,ModulePlaceholderPage}.tsx`, admin/driver/parent home pages and three test files.
- Backend: `app/core/version.py`, `app/schemas/meta.py`, `app/api/meta.py`, `app/tests/test_meta.py`.

**Files modified**
- `backend/app/api/{health,router}.py` (phase constant, meta router), `backend/app/tests/test_health.py`, `frontend/src/{App,main}.tsx`, `frontend/src/App.test.tsx`, `frontend/package.json` (user-event test dependency), this README and API/testing docs.

**Functionality implemented**
- Reusable design-system components using the specified navy/teal/amber/red/green palette, responsive cards, badges, fields, empty states, toasts and loading states.
- React Router navigation: foundation screen, login preview, administrator sidebar (12 modules, mobile drawer), driver and parent bottom-tab shells.
- Admin overview skeleton with six metric placeholders, map and activity empty states, all honestly labelled with the phase that will connect them.
- Backend-driven module availability via `GET /api/meta`; placeholder pages read phase/status from the API with loading/error/retry states.
- Clearly labelled preview role selection in `sessionStorage`. It is **not authentication** and does not check or store credentials.

**Tests performed**
- `pytest`: 6 passed; `alembic check`: no schema drift.
- Vitest: 9 passed across 3 files (foundation states, login preview navigation, layouts and role guard).
- `npm run build`: TypeScript and Vite production build succeeded.
- Note: a final rerun after a test-only assertion change was blocked by machine resource exhaustion (approximately 470 MB free RAM and a nearly full C: drive). Vitest was then configured to use a single sequential worker to reduce memory use on constrained machines.

**Remaining issues / honest limitations**
- Login is a UI preview only — no real authentication, JWT or authorization yet (Phase 3).
- All feature modules are navigation shells; no student, trip, GPS, incident or report data exists yet.
- No PWA manifest/service worker yet (planned with the mobile applications).

**Next phase**
- Phase 3 — completed; see report below.

---

## Phase 3 report

**Files created**
- Backend: `app/core/{security,dependencies}.py`, `app/schemas/auth.py`, `app/api/{auth,users}.py`, `app/tests/{test_auth,test_users}.py`, `scripts/seed_demo_users.py`.
- Frontend: `src/types/auth.ts`, `src/services/{auth,token}.ts`, `src/features/auth/AuthContext.tsx`.

**Files modified**
- Backend: `requirements.txt`, `app/core/{config,version}.py`, `app/api/{router,meta}.py`, `app/main.py`, `app/tests/{conftest,test_meta}.py`, `.env.example`.
- Frontend: `src/{App,main}.tsx`, `src/pages/LoginPage.tsx`, `src/features/auth/RoleGuard.tsx`, `src/layouts/{AdminLayout,MobileLayout}.tsx`, `src/services/api.ts`, `src/components/DemoBanner.tsx`, `src/pages/FoundationPage.tsx`, three test files and `vite.config.ts`.
- Removed the Phase 2 `AuthPreviewContext.tsx` (no longer used).

**Functionality implemented**
- bcrypt password hashing with a 72-byte guard and a dummy hash round for unknown usernames.
- HS256 JWT access tokens signed with `SECRET_KEY`, carrying user id, role, issuer, issue and expiry claims; configurable lifetime.
- `POST /api/auth/login` (JSON), `POST /api/auth/token` (OAuth2 form for Swagger) and `GET /api/auth/me`.
- Reusable dependencies for authenticated users and role restrictions; administrator-only `GET/POST /api/users`.
- Frontend token storage in `sessionStorage`, an Axios bearer-token interceptor, session restore via `/api/auth/me`, real sign-out, and route guards that enforce the backend role (`guardian` → `/parent`).
- Isolated in-memory SQLite test database so authentication tests never touch the development database.

**Tests performed**
- `pytest`: 17 passed; `alembic check`: no schema drift.
- Vitest: 11 passed across 3 files; `npm run build`: TypeScript + Vite production build succeeded.
- Demo users seeded locally; login, `/me` and role-restricted endpoints verified through the test client.

**Remaining issues / honest limitations**
- No refresh tokens or server-side revocation: signing out clears only browser storage, and a stolen token stays valid until expiry.
- No password reset, account lockout, rate limiting or email verification yet.
- Role enforcement exists at the API and route level, but business data endpoints are still to be built in later phases.
- Demo credentials are intentionally hard-coded in the seeding script and login page; they must never be used in a real deployment.

**Next phase**
- Phase 4 — completed; see report below.

---

## Phase 4 report

**Files created**
- Backend: `app/schemas/people.py`, `app/api/people_access.py`, `app/api/students.py`, `app/api/guardians.py`, `app/services/people.py`, `app/tests/test_students.py`, `app/tests/test_guardians.py`.
- Frontend: `src/types/people.ts`, `src/services/people.ts`, `src/pages/admin/{AdminStudentsPage,AdminGuardiansPage}.tsx`, `src/pages/parent/ParentChildrenPage.tsx`, `src/pages/PeoplePages.test.tsx`.

**Files modified**
- Backend: `app/api/router.py`, `app/api/meta.py`, `app/core/version.py`, `app/tests/{conftest,test_meta}.py`.
- Frontend: `src/App.tsx`, `src/pages/admin/AdminOverviewPage.tsx`, `src/pages/parent/ParentHomePage.tsx`, `src/layouts/RoleLayouts.test.tsx`, `src/test/setup.ts`.
- Documentation: root README plus API, architecture and testing guides.

**Functionality implemented**
- `GET/POST/PATCH/DELETE /api/students` with code normalisation, uniqueness checks, pagination and `q`/`status` filters.
- Guardian linking endpoints (`GET/POST/DELETE /api/students/{id}/guardians`) with primary-flag handling.
- `GET/POST/PATCH/DELETE /api/guardians`, plus `GET /api/guardians/me` for the signed-in guardian.
- Read scoping in `app/api/people_access.py`: admins see all students, guardians see only linked children, drivers are denied. Writes require the admin role.
- Admin React screens with search, filters, create/edit forms, two-step deletes and expandable guardian/student lists; parent children screen backed by the scoped API.
- Admin overview student/guardian counts and parent home child list now come from real API responses.
- Explicit test-container cleanup to prevent jsdom DOM leaking between Vitest tests.

**Tests performed**
- `pytest`: 28 passed; `alembic check`: no schema drift.
- Vitest: 20 passed across 4 files; `npm run build`: TypeScript + Vite production build succeeded.
- API tests cover scoping, validation, duplicate codes, pagination, guardian links and role denials.

**Remaining issues / honest limitations**
- Guardian self-service is read-only; profile and link changes still require an administrator.
- No bulk import, photo upload, fingerprint enrolment or route/bus assignment UI yet (later phases).
- Deletion is blocked when trips or events reference a student; there is no archive/restore workflow yet.
- The seeded `parent` user has no guardian profile until an administrator creates a guardian with its `user_id`.

**Next phase**
- Phase 5 — completed; see report below.

---

## Phase 5 report

**Files created**
- Backend: `app/schemas/fleet.py`, `app/api/fleet_access.py`, `app/api/buses.py`, `app/api/drivers.py`, `app/api/routes.py`, `app/services/fleet.py`, `app/tests/{test_buses,test_drivers,test_routes}.py`.
- Frontend: `src/types/fleet.ts`, `src/services/fleet.ts`, `src/pages/admin/{AdminFleetPage,AdminDriversPage,AdminRoutesPage}.tsx`, `src/pages/FleetPages.test.tsx`.

**Files modified**
- Backend: `app/api/router.py`, `app/api/meta.py`, `app/core/version.py`, `app/tests/test_meta.py`.
- Frontend: `src/App.tsx`, `src/pages/admin/AdminOverviewPage.tsx`, `src/pages/driver/DriverHomePage.tsx`, `src/layouts/RoleLayouts.test.tsx`.
- Documentation: root README plus API, architecture and testing guides.

**Functionality implemented**
- `GET/POST/PATCH/DELETE /api/buses` with normalised unique registration numbers/device IDs, capacity validation, pagination, `q`/`status` filters and 409 on referenced deletes.
- Bus↔driver assignments (`GET/POST/DELETE /api/buses/{id}/drivers`) with effective dates and duplicate protection.
- `GET/POST/PATCH/DELETE /api/drivers` plus `GET /api/drivers/me`; driver accounts must be driver-role users, one profile per user.
- `GET/POST/PATCH/DELETE /api/routes`, ordered stop endpoints (`GET/POST /api/routes/{id}/stops`, `PATCH/DELETE /api/stops/{id}`), coordinate/sequence validation and active student counts.
- Fleet scoping in `app/api/fleet_access.py`: admins see everything, drivers see their assigned buses and active routes, guardians see buses/routes used by their children, and driver records are admin/driver only. All writes require the admin role.
- Admin fleet, driver and route screens with search, filters, create/edit forms, two-step deletes, driver links and stop management; driver home now lists assigned buses from the API.

**Tests performed**
- `pytest`: 50 passed; `alembic check`: no schema drift.
- Vitest: 29 passed across 5 files; `npm run build`: TypeScript + Vite production build succeeded.
- API tests cover CRUD, validation, uniqueness, role scoping, assignments, ordered stops and 409 delete protection.

**Remaining issues / honest limitations**
- At the end of Phase 5, guardian bus/route scoping was API-only; the assignment UI and parent view arrived in Phase 6.
- Trips join buses, drivers and routes, but there is no student manifest until boarding events arrive in Phase 9.
- No device IDs are registered with hardware; `hardware_connected` remains `false`.
- Route and stop edits have no map picker yet — coordinates are entered numerically.

**Next phase**
- Phase 6 — completed; see report below.
- Phase 7 — completed; see report below.

---

## Phase 6 report

**Files created**
- Backend: `app/schemas/assignments.py`, `app/api/assignment_access.py`, `app/api/assignments.py`, `app/services/assignments.py`, `app/tests/test_assignments.py`.
- Frontend: `src/types/assignments.ts`, `src/services/assignments.ts`, `src/pages/admin/AdminAssignmentsPage.tsx`, `src/pages/AssignmentsPages.test.tsx`.

**Files modified**
- Backend: `app/api/router.py`, `app/api/meta.py`, `app/core/version.py`, `app/tests/test_meta.py`.
- Frontend: `src/config/navigation.ts`, `src/App.tsx`, `src/pages/parent/ParentChildrenPage.tsx`, `src/layouts/RoleLayouts.test.tsx`, `src/pages/PeoplePages.test.tsx`.
- Documentation: root README plus API, architecture and testing guides.

**Functionality implemented**
- `GET/POST/PATCH/DELETE /api/transport-assignments` with nested student/route/bus/stop summaries, pagination, `q`/`status`/`student_id`/`route_id`/`bus_id` filters and administrator-only writes.
- Reference validation for student, route, bus and both stops; stops must belong to the selected route; one active assignment per student/route/effective date.
- Role scoping in `app/api/assignment_access.py`: admins see all, guardians see only linked children's assignments, drivers receive 403, and anonymous callers receive 401.
- Admin Assignments screen with create/edit forms, route-dependent stop selects, search/filters and two-step deletes; parent child cards now show each child's route, bus and stop details.
- Assignment changes immediately affect route `student_count` and Phase 5 guardian bus/route scoping; no database migration was required.

**Tests performed**
- `pytest`: 57 passed; `alembic check`: no schema drift.
- Vitest: 33 passed across 6 files; `npm run build`: TypeScript + Vite production build succeeded.
- API tests cover nested responses, filters, reference/stop validation, duplicate protection, route switching, deletion, guardian scoping and driver denial.

**Remaining issues / honest limitations**
- Trips were not implemented at the end of Phase 6; Phase 7 now uses active assignments for guardian trip scoping.
- Stop selection is numeric/text-based; there is no map picker.
- Guardians can view assignment details but cannot request changes.

**Next phase**
- Phase 7 — completed; see report below.

---

## Phase 7 report

**Files created**
- Backend: `app/schemas/trips.py`, `app/api/trip_access.py`, `app/api/trips.py`, `app/services/trips.py`, `app/tests/test_trips.py`.
- Frontend: `src/types/trips.ts`, `src/services/trips.ts`, `src/pages/admin/AdminTripsPage.tsx`, `src/pages/driver/DriverTripPage.tsx`, `src/pages/TripsPages.test.tsx`.

**Files modified**
- Backend: `app/api/router.py`, `app/api/meta.py`, `app/core/version.py`, `app/tests/test_meta.py`.
- Frontend: `src/App.tsx`, `src/pages/driver/DriverHomePage.tsx`, `src/layouts/RoleLayouts.test.tsx`.
- Documentation: root README plus API, architecture and testing guides.

**Functionality implemented**
- `GET/POST/PATCH/DELETE /api/trips` with nested route/bus/driver summaries, `q`/`status`/`trip_type`/`driver_id`/`route_id`/`bus_id` filters and pagination.
- Lifecycle actions `start`, `complete`, `delay` and `cancel` with legal transitions, `actual_start`/`actual_end` timestamps and a 409 conflict when a bus or driver already has an active trip; updates reject null fields and cannot move an active trip onto a busy bus/driver.
- Role scoping: admins manage all trips; drivers see and manage only their own trips; guardians see only trips for routes used by active assignments of their linked children; anonymous callers receive 401.
- Admin Trips screen with create/edit forms, status/type filters, two-step cancel/delete and single-click start/complete/delay; driver workspace and home screen show only scoped trips with the actions allowed to a driver.
- Meta and navigation now report Phase 7 with `trips` available. No schema migration was needed: the `trips` table already existed in the Phase 1 schema.

**Tests performed**
- `pytest`: 66 passed; `alembic check`: no schema drift.
- Vitest: 39 passed across 7 files; `npm run build`: TypeScript + Vite production build succeeded.
- API tests cover scheduling, filtering, nested responses, reference validation, rescheduling, all lifecycle transitions, active-trip conflicts, role scoping and deletion.

**Remaining issues / honest limitations**
- No student manifest or passenger reconciliation until boarding/exiting events arrive in Phase 9.
- Statuses are explicit actions only; there is no clock-based automatic start/complete scheduler.
- There is no map-based route selection or conflict calendar view for drivers.
- Guardian trip visibility is inherited from active route assignments, not from individual trip bookings.

**Next phase**
- Phase 8 — completed; see report below.

---

## Phase 8 report

**Files created**
- Backend: `app/schemas/fingerprints.py`, `app/api/fingerprint_access.py`, `app/api/fingerprints.py`, `app/services/fingerprints.py`, `app/tests/test_fingerprints.py`.
- Frontend: `src/types/fingerprints.ts`, `src/services/fingerprints.ts`, `src/pages/admin/AdminFingerprintPage.tsx`, `src/pages/FingerprintPages.test.tsx`.

**Files modified**
- Backend: `app/api/router.py`, `app/api/meta.py`, `app/core/version.py`, `app/tests/test_meta.py`.
- Frontend: `src/App.tsx`, `src/pages/parent/ParentChildrenPage.tsx`, `src/layouts/RoleLayouts.test.tsx`, `src/pages/{PeoplePages,AssignmentsPages}.test.tsx`.
- Documentation: root README plus API, architecture and testing guides.

**Functionality implemented**
- `GET/POST/PATCH/DELETE /api/fingerprint-enrollments` with nested student summaries, `q`/`status`/`student_id` filters, pagination and administrator-only writes.
- Template uniqueness per device (including the no-device case), student reference validation, immutable `student_id` on update, and explicit non-null guards for `sensor_template_id` and `status`.
- Status bookkeeping: `pending` clears timestamps, `enrolled` stamps `enrolled_at` once and clears `disabled_at`, and `disabled` stamps `disabled_at` while preserving the enrolment time.
- Role scoping in `app/api/fingerprint_access.py`: admins see all enrolments, guardians see only linked children's metadata, drivers receive 403, and anonymous callers receive 401.
- Admin Fingerprint screen with create/edit forms, student/status filters, two-step deletion and prominent "metadata only" messaging; parent child cards now show each child's enrolment status, device and template ID.
- Meta and navigation now report Phase 8 with `fingerprint` available. No schema migration was needed: the `fingerprint_enrollments` table already existed in the Phase 1 schema.

**Tests performed**
- `pytest`: 71 passed; `alembic check`: no schema drift.
- Vitest: 43 passed across 8 files; `npm run build`: TypeScript + Vite production build succeeded.
- API tests cover CRUD, filters, pagination, validation, per-device duplicates, timestamp transitions, role scoping, student reference protection and deletion.
- Frontend tests cover listing enrolment metadata, creating an enrolment from the form, two-step deletion and the placeholder phase now pointing at Phase 10.

**Remaining issues / honest limitations**
- Enrolment is manual metadata entry; there is no device handshake or live AS608 enrolment flow until the hardware phases.
- No boarding/exiting events yet, so an enrolment cannot be exercised in a real scan (Phase 9).
- Template IDs are stored as opaque strings; the backend cannot verify that a sensor actually issued the value.
- No retention/audit workflow for revoking or re-enrolling a template beyond the `disabled` status.

**Next phase**
- Phase 9 — completed; see report below.

---

## Phase 9 report

**Files created**
- Backend: `app/schemas/boarding.py`, `app/api/boarding_access.py`, `app/api/boarding.py`, `app/services/boarding.py`, `app/tests/test_boarding.py`.
- Frontend: `src/types/boarding.ts`, `src/services/boarding.ts`, `src/pages/admin/AdminBoardingPage.tsx`, `src/pages/driver/DriverPassengersPage.tsx`, `src/pages/BoardingPages.test.tsx`.

**Files modified**
- Backend: `app/api/router.py`, `app/api/meta.py`, `app/core/version.py`, `app/tests/test_meta.py`.
- Frontend: `src/config/navigation.ts`, `src/App.tsx`.
- Documentation: root README plus API, architecture and testing guides.

**Functionality implemented**
- `POST /api/events/boarding` and `POST /api/events/exiting`, plus `GET /api/boarding-events`, `GET /api/boarding-events/{id}` and `PATCH /api/boarding-events/{id}` for search, pagination, correction and voiding.
- `GET /api/trips/{id}/passengers` returns the trip manifest: active route assignments filtered by bus/effective date, de-duplicated per student, with each student's boarding/exiting event and `pending`/`boarded`/`exited` state plus expected/boarded/exited counts.
- Events require an `active` trip, derive `bus_id` from the trip, and validate that the student has an active assignment on that route and bus (HTTP 422). Duplicate boarding/exiting records are rejected with HTTP 409, and a student must board before exiting.
- Fingerprint `verification_method` requires an `enrolled` template for the student and optional device (HTTP 422); manual verification remains the default. No fingerprint images or raw templates are accepted.
- Corrections keep the student, trip and event type immutable; `status` supports `recorded`, `corrected` and `void`, and voiding is guarded so an active exiting record cannot outlive its boarding record.
- Role scoping in `app/api/boarding_access.py`: admins manage all events, drivers manage only their own trips, guardians read only events for linked children, and anonymous callers receive 401. Manifest reads reuse the trip scoping rules.
- Admin Boarding screen with record form, search/event-type/status filters, correction and two-step voiding; driver Passengers tab shows the active trip manifest with Board/Exit actions and manual/fingerprint selection.
- Meta and navigation now report Phase 9 with `boarding` available. No schema migration was needed: the `boarding_events` table already existed in the Phase 1 schema.

**Tests performed**
- `pytest`: 76 passed; `alembic check`: no schema drift.
- Vitest: 48 passed across 9 files; `npm run build`: TypeScript + Vite production build succeeded.
- API tests cover the full manifest lifecycle, corrections/voids, duplicate and ordering guards, active-trip and assignment validation, fingerprint enrolment checks, role scoping (admin/driver/guardian/anonymous) and manifest filtering.
- Frontend tests cover the admin event list, manual event creation, two-step voiding, the driver manifest with boarding actions and the boarding service contract.

**Remaining issues / honest limitations**
- Fingerprint events assume the AS608 sensor already matched on the device; there is no device handshake, scan ingest endpoint or offline queue until the hardware phases.
- Event timestamps are server-generated; the API does not yet accept a device-reported scan time.
- The manifest covers the trip's route/bus assignments only — there is no booking or ad-hoc passenger flow.
- There is no clock-based automatic reconciliation or notification when a boarded student is missing at exit.

---

## Phase 10 report

**Files created**
- Backend: `app/schemas/gps.py`, `app/api/gps_access.py`, `app/api/gps.py`, `app/services/gps.py`, `app/tests/test_gps.py`.
- Frontend: `src/types/gps.ts`, `src/services/gps.ts`, `src/components/FleetMap.tsx`, `src/pages/admin/AdminLiveMapPage.tsx`, `src/pages/parent/ParentBusMapPage.tsx`, `src/pages/GpsPages.test.tsx`.

**Files modified**
- Backend: `app/api/router.py`, `app/api/meta.py`, `app/core/version.py`, `app/tests/test_meta.py`.
- Frontend: `src/App.tsx`, `src/layouts/RoleLayouts.test.tsx`.
- Documentation: root README plus API, architecture, testing and hardware guides.

**Functionality implemented**
- `GET /api/gps-positions` with role-scoped history, `bus_id`/`trip_id`/`source`/`since`/`until` filters and pagination; `GET /api/gps-positions/latest` returns one newest position per visible bus; `GET /api/gps-positions/{id}` returns details.
- `POST /api/gps-positions` records a position with an explicit `source` (`device`, `simulation`, `manual`, default `manual`), coordinates range-checked, non-negative accuracy, and `trip_id` required to match `bus_id`. Future timestamps beyond five minutes are rejected.
- `GET /api/trips/{id}/track` returns the ordered GPS track for a trip using the Phase 7 trip scoping rules.
- Role scoping in `app/api/gps_access.py`: admins see all positions; drivers see positions for assigned buses and may write for assigned buses/trips; guardians read positions only for buses linked to their children's active assignments; anonymous callers receive 401 and unauthorized writes receive 403.
- Admin **Live fleet map** with Leaflet/OpenStreetMap markers, latest-position table, manual/simulated recording form, 30-second refresh and a prominent **DEMO MODE** notice. Parent **Bus map** is read-only and guardian-scoped.
- Every position row and marker is labelled by source; the UI reports that GPS hardware is **Not connected** instead of implying live tracking.
- Meta and navigation now report Phase 10 with `gps` available. No schema migration was needed: the `gps_positions` table already existed in the Phase 1 schema.

**Tests performed**
- `pytest`: 79 passed; `alembic check`: no schema drift.
- Vitest: 54 passed across 10 files; `npm run build`: TypeScript + Vite production build succeeded.
- API tests cover ingestion, source defaults/filters, latest-per-bus, trip tracks, bus/trip validation, future timestamps, pagination, role scoping (admin/driver/guardian/anonymous) and write denial.
- Frontend tests cover the admin live map + position form, honest DEMO/source labels, the guardian read-only map and empty states.

**Remaining issues / honest limitations**
- No GPS hardware or authenticated device ingest exists yet; `POST /api/devices/gps` and device credentials arrive in the hardware phase.
- The map displays the latest point per bus but does not yet draw the full trip track polyline, add stop overlays or detect stale positions by threshold.
- Manual/simulated positions can be entered by an admin or assigned driver, but there is no background simulator process generating a moving fleet.
- Position history is retained indefinitely; no retention or pruning policy exists yet.

---

## Licence / safety note

Prototype software. Do not use real children's biometric data. Hardware enrollment must use test data and consenting volunteers until appropriate legal, privacy, consent and security safeguards are in place.
