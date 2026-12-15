# Architecture

## One system, one database

```
React + TypeScript (Vite, Tailwind)
        |  REST/JSON via Axios (VITE_API_BASE_URL)
        v
FastAPI backend  -- SQLAlchemy 2.x -->  SQLite3 (local) / PostgreSQL (hosted)
        ^
        |  authenticated device REST (X-Device-Token)
   Node-RED gateway  <-- Wi-Fi HTTP --  ESP32 + RC522 RFID + optional GPS
        |                                    |
        |  parent e-mail / Telegram          +-- SIM800L GSM (SMS only)
```

Administrators, drivers, parents and devices all use the **same** backend and the **same** database. There is no separate database per interface.

## Core components

| Component | Implementation |
| --- | --- |
| API | FastAPI app in `backend/app/main.py`, routers under `backend/app/api/` |
| Configuration | `pydantic-settings`, root `.env`, defaults in `backend/app/core/config.py` |
| Logging | `dictConfig` console logging, set up once at startup |
| Database engine | `create_engine`; SQLite adds `check_same_thread=False`, `PRAGMA foreign_keys=ON` and WAL |
| Sessions | `sessionmaker`, `get_db()` FastAPI dependency |
| Schema | SQLAlchemy declarative models in `backend/app/models/` |
| Migrations | Alembic, `render_as_batch=True` for SQLite DDL |
| Validation | Pydantic v2 response/request models |

## Authentication flow

```
Browser (sessionStorage: JWT)
   |  Authorization: Bearer <token>  (Axios request interceptor)
   v
FastAPI oauth2_scheme -> decode_access_token -> get_current_user -> get_current_active_user
   |                                                        |
   |                                                        +-> require_roles(UserRole.ADMIN)
   v
SQLAlchemy User lookup in the same database
```

- Passwords are hashed with bcrypt in `app/core/security.py`; only `password_hash` is stored.
- JWTs are HS256, signed with `SECRET_KEY`, include `sub`/`role`/`iss`/`iat`/`exp`/`type`, and expire after `ACCESS_TOKEN_EXPIRE_MINUTES`.
- `app/core/dependencies.py` centralizes 401/403 handling. Feature routers opt into roles with `require_roles(...)`.
- The frontend maps backend `guardian` to the `/parent` workspace and restores sessions through `GET /api/auth/me`.
- There is no token revocation or refresh token; sign-out clears browser storage.

## People data access

```
Admin people screens  ─┐
                       ├─> /api/students, /api/guardians ─> FastAPI dependencies ─> SQLite
Parent child screen   ─┘                                   │
Driver workspace      ──> no people endpoints (403) <───────┘
```

- `app/api/people_access.py` centralizes role scoping: admins read all people, guardians read only students linked through `Guardian.user_id` and `StudentGuardian`, and drivers are denied with HTTP 403.
- Writes use `require_roles(UserRole.ADMIN)` directly in `students.py` and `guardians.py`; unauthenticated requests are rejected before role checks.
- `app/services/people.py` flattens SQLAlchemy relationship objects into Pydantic response models, so the UI receives guardian summaries on students and student summaries on guardians.
- List endpoints return `{ items, total, limit, offset }`; `q`, `status`, `limit` and `offset` are validated at the router boundary.
- Unique student codes and foreign-key `RESTRICT` relationships are translated into HTTP 409 responses instead of leaking database errors.
- Frontend Axios calls live in `src/services/people.ts` and reuse the shared bearer-token interceptor; route guards continue to enforce the backend role before rendering people screens.

## Fleet data access

```
Admin fleet/routes screens ─┐
                            ├─> /api/buses, /api/drivers, /api/routes, /api/stops ─> SQLite
Driver home screen         ─┘              │
Parent workspace           ──> scoped bus/route reads <──┘
```

- `app/api/fleet_access.py` centralizes role scoping: admins read all buses, drivers and routes; drivers are limited to buses with an active `BusDriverAssignment` and to active routes; guardians are limited to buses and routes reached through their children's active `StudentTransportAssignment` rows. Driver records are admin/driver only.
- Writes are guarded by `require_roles(UserRole.ADMIN)` in `buses.py`, `drivers.py` and `routes.py`; the `PATCH`/`DELETE /api/stops/{id}` endpoints live in a dedicated router mounted at `/api/stops`.
- `app/services/fleet.py` flattens bus↔driver and route↔stop relationships into response models and computes the active student count for each route.
- Unique registration numbers, device IDs, driver codes and route names are checked before commit; IntegrityErrors from `RESTRICT` foreign keys are translated to HTTP 409.
- Stop coordinates and capacity are validated at the Pydantic boundary as well as by database CHECK constraints.
- Frontend Axios calls live in `src/services/fleet.ts`; the admin fleet, driver and route screens reuse the existing bearer interceptor and toast/error patterns.

## Student transport assignments

```
Admin assignments screen ─┐
                          ├─> /api/transport-assignments ─> SQLite
Parent child screen      ─┘          │
Driver workspace         ──> 403 <───┘
```

- `app/api/assignment_access.py` scopes reads to the guardian's linked children; admins see all assignments and drivers are denied with HTTP 403.
- `app/api/assignments.py` validates that student, route, bus and stop references exist, that both stops belong to the selected route, and that only one active assignment exists per student/route/effective date.
- `app/services/assignments.py` flattens the five related records into a single response with student/route/bus/stop summaries.
- Route `student_count` and guardian bus/route scoping are derived from active rows in `student_transport_assignments`, so creating, updating or deleting an assignment takes effect immediately without a separate sync step.
- The admin screen loads students, routes, buses and route stops through the existing people/fleet services; the parent screen reuses the guardian-scoped assignment endpoint and degrades gracefully if it fails.
- No schema migration was needed: the model and table already existed in the initial schema.

## Trip scheduling and lifecycle

```
Admin trips screen ──┐
                     ├─> /api/trips ─> SQLite
Driver workspace ────┘        │
                              └─> start / complete / delay / cancel
```

- `app/api/trip_access.py` scopes reads: admins see every trip, drivers see only trips assigned to their profile, and guardians see only trips whose route appears on an active assignment for a linked child.
- `app/api/trips.py` separates scheduling (`POST`/`PATCH`) from lifecycle actions. Illegal transitions return 409; starting a trip also rejects a second active trip for the same bus or driver.
- `app/services/trips.py` flattens route, bus and driver relationships, deriving the driver display name from the linked user account without exposing the user record.
- `PATCH` cannot change status; every status change must go through a lifecycle endpoint so timestamps and conflict checks stay consistent.
- Admin Trips, driver home and driver workspace screens share `src/services/trips.ts`; lifecycle buttons are disabled for invalid states and cancel/delete use two-step confirmation.
- No schema migration was needed: the `trips` model and its foreign keys already existed in the initial schema.

## RFID cards

```
Admin RFID screen ────────┐
                          ├─> /api/rfid-cards ─> rfid_cards ─> SQLite
Parent child screen      ─┘          │
Driver workspace         ──> 403 <───┘
```

- One card UID maps to exactly one student. Only the normalised UID, a label and a status are stored; there is no card secret, image or biometric template anywhere in the schema.
- `app/api/rfid_access.py` centralizes read scoping: admins see all cards, guardians see only cards for students linked through `StudentGuardian`, and drivers are denied with HTTP 403. Writes use `require_roles(UserRole.ADMIN)`.
- `app/api/rfid.py` normalises the UID (uppercase hex, separators removed), enforces global UID uniqueness, allows only one `enrolled` card per student, and keeps `student_id` immutable after creation.
- Status changes are interpreted in one helper: `pending` clears both timestamps, `enrolled` sets `assigned_at` once and clears `disabled_at`, and `disabled` records `disabled_at` without discarding the original assignment time.
- `app/services/rfid.py` flattens the student relationship into the response. Deleting a card is allowed; deleting a student with cards returns 409 until the links are removed.
- The admin screen and the parent child cards share `src/services/rfid.ts`. The parent call is supplementary, so a failure never hides the child list.
- Migration `b8c9d0e1f2a3` creates `rfid_cards`, drops the obsolete `fingerprint_enrollments` table and converts existing `fingerprint` verification values to `rfid`.

## Boarding and exiting events

```
Admin Boarding screen ──┐
Driver Passengers tab ──┼─> /api/events/boarding|exiting ─> boarding_events ─> SQLite
Guardian history (read) ┘            │
                                     └─> /api/trips/{id}/passengers (manifest)
```

- `app/api/boarding_access.py` centralizes scoping: admins manage every event, drivers manage only events on trips assigned to their profile, and guardians read only events for students linked through `StudentGuardian`. Manifest reads reuse the shared trip scoping helpers.
- `app/api/boarding.py` validates that the trip is active, derives `bus_id` from the trip, and requires an active assignment on the trip's route and bus. It rejects duplicate boarding/exiting records and enforces board-before-exit ordering.
- `verification_method=rfid` only checks card metadata: an `enrolled` card must exist for the student. Card UIDs and biometric data are never accepted on this endpoint; the authenticated device API resolves the UID to the student.
- Corrections keep student, trip and event type immutable. `status` moves between `recorded`, `corrected` and `void`, and an active exiting event blocks voiding its boarding event.
- `app/services/boarding.py` flattens student/trip summaries for events and builds manifest entries. The manifest de-duplicates assignment history per student, filters by bus/effective date, ignores void events, and reports `pending`/`boarded`/`exited` with expected/boarded/exited counts.
- Admin Boarding and the driver Passengers tab share `src/services/boarding.ts`.
- No schema migration was needed: the `boarding_events` model, unique constraint (student, trip, event type) and coordinate checks already existed in the initial schema.

## GPS positions and fleet map

```
Admin Fleet map ──┐
Guardian Bus map ──────┼─> /api/gps-positions ─────────────> gps_positions ─> SQLite
Driver API writes ─────┘           │
                                   └─> /api/gps-positions/latest
                                   └─> /api/trips/{id}/track
```

- `app/api/gps_access.py` centralizes read scoping and write checks. Admins see all positions. Drivers see positions for buses with an active `BusDriverAssignment` and may write for those buses/trips. Guardians see positions for buses reached through active `StudentTransportAssignment` rows for linked children. Anonymous reads/writes receive 401.
- `app/api/gps.py` validates the bus reference, requires `trip_id` to belong to that bus, range-checks coordinates and accuracy, and rejects `recorded_at` more than five minutes in the future. `source` is mandatory at the data level and defaults to `manual` for API writes.
- `/api/gps-positions/latest` uses a window function partitioned by `bus_id` so the map receives exactly one newest row per visible bus without N+1 queries. History is paginated newest first; `/api/trips/{id}/track` reuses the shared trip scoping and returns oldest first.
- `app/services/gps.py` flattens the bus/trip relationships into the response. Positions are explicit about their origin: `device`, `simulation` or `manual`. There is no hidden default that could present simulated data as live hardware.
- The admin **Fleet map** and guardian **Bus map** share `src/components/FleetMap.tsx` (Leaflet + OpenStreetMap, circle markers so no image assets are required) and `src/services/gps.ts`. The admin form records manual/simulated points; both screens label every source and switch from **SIMULATION MODE** to **DEVICE GPS ACTIVE** only when a recent authenticated device heartbeat exists.
- Authenticated device ingestion is implemented at `POST /api/devices/gps`. It writes through the same validated storage path with `source=device`, deriving the bus from the device token, so there is only one GPS pipeline.

## Authenticated device telemetry

```
ESP32 (X-Device-Token) ── Wi-Fi HTTP ── Node-RED proxy ─┐
                        ├─> /api/devices/heartbeat ─> devices.last_seen_at ─> /api/health
                        ├─> /api/devices/gps ─────────> gps_positions (source=device)
                        ├─> /api/devices/roster ──────> rfid_cards + student contacts
                        ├─> /api/devices/rfid-event ──> record_boarding_event
                        │                               └─> boarding_events + notifications
                        ├─> /api/devices/trips/start ─> trips.start
                        └─> /api/devices/trips/{id}/complete ─> trips.complete
```

- `devices` stores `device_id`, optional `bus_id`, `token_hash`, `firmware_version`, `is_active`, `last_seen_at` and `created_at`. Raw tokens (`smd_...`) are returned once at registration or rotation and never stored or listed.
- `app/services/devices.py` centralises token generation (`secrets.token_urlsafe`), SHA-256 hashing, the online check and active-trip lookup. `app/core/dependencies.py` exposes `get_current_device` (header `X-Device-Token`) and `require_device_provisioner` (admin JWT or `X-Provisioning-Key`).
- `POST /api/devices/register` enforces unique device ids and one device per bus. `PATCH /api/devices/{device_id}` reassigns or deactivates; `POST /api/devices/{device_id}/token` rotates the token and invalidates the old one immediately.
- `POST /api/devices/gps` rejects an extra `source` field and always stores `device`; the bus comes from the token. `trip_id` is optional and must belong to that bus, otherwise the current active trip is attached. `normalise_recorded_at` is shared with the web GPS API.
- `GET /api/devices/roster` returns every enrolled card linked to an active student, including class and primary guardian contact, so the ESP32 can reject unknown cards offline and Node-RED can notify parents.
- `POST /api/devices/rfid-event` resolves the UID to one student, then calls `record_boarding_event`, so trip activity, assignment matching, ordering and duplicates behave exactly as manual entry. `client_event_id` (the firmware `event_id`) is unique: a retried POST returns the original event with HTTP 200 instead of duplicating it. Offline events may carry their original timestamp and sync after the trip completed.
- `POST /api/devices/trips/start` starts the bus's next scheduled trip (idempotent if one is already active). `POST /api/devices/trips/{id}/complete` refuses with 409 while students remain onboard.
- `/api/health` reports `hardware_connected` and `devices_online` from heartbeats newer than `DEVICE_HEARTBEAT_TIMEOUT_SECONDS`. The frontend `useHardwareStatus` hook polls health and drives the map banners, overview badge and status page.
- Firmware lives in `hardware/esp32/` (PlatformIO: ArduinoJson, MFRC522, TinyGPSPlus, LiquidCrystal_I2C) with non-blocking FreeRTOS tasks for HTTP and GSM. The Node-RED flow is `hardware/nodered/flows.json`; a standard-library simulator in `hardware/simulator/` uses the same endpoints, so it exercises production rules.

## Guardian notifications

```
Boarding / trip lifecycle / incidents / inspections
        |  service hooks (same DB session)
        v
app/services/notifications.py --> notifications table --> /api/notifications
        ^                                              |
   Admin compose form                          Guardian Alerts tab
```

- `app/services/notifications.py` is the single fan-out point. It resolves guardians through `StudentGuardian` and, for trip-wide events, through active `StudentTransportAssignment` rows matching the trip's route and bus. Every generated row is stored with `delivery_status=simulated` because no external provider exists.
- Hooks in `app/api/boarding.py`, `app/api/trips.py`, `app/api/incidents.py` and `app/api/inspections.py` create notifications after the primary write commits, so a notification failure cannot roll back a safety record.
- `app/api/notification_access.py` enforces the inbox boundary: admins read all rows, guardians read only rows addressed to their guardian profile, and drivers are denied. `PATCH` only changes `read_at`; message content is immutable.
- `app/services/notification_responses.py` flattens guardian, student and trip summaries so the client never needs follow-up requests.
- The administrator Notifications screen and the guardian Alerts screen share `src/services/notifications.ts`; the UI uses the new `MetricCard`, `SectionHeading` and `StatusPill` design components and labels delivery as simulated.
- No schema migration was needed: the `notifications` model, guardian/student/trip foreign keys and the guardian/created index already existed in the initial schema.

## Safety incidents and inspections

```
Admin Safety centre ────────┐
Driver Safety tab ──────────┼──> /api/incidents ───────────> incidents ──────> SQLite
Guardian read (scoped) ─────┘             │
                                          └──> notification fan-out
Driver / Admin ─────────────────> /api/trips/{id}/inspection ──> bus_inspections
                                          └──> discrepancy fan-out
```

- `app/api/incident_access.py` composes the scoping helpers from people, fleet and trips: admins see/triage everything; drivers see incidents tied to their profile, own trips or assigned buses and may report only against their own trip or an actively assigned bus; guardians see incidents tied to their children and cannot write.
- `app/api/incidents.py` resolves an optional trip/bus pair, derives the bus and driver from the trip, validates references and stores `reported_at` server-side. Triage is administrator-only and limited to `status` and `description`.
- `app/api/inspection_access.py` limits inspections to administrators and the trip's assigned driver. `app/api/inspections.py` enforces the completed-trip requirement and one-inspection-per-trip rule, derives `driver_id` from the trip and notifies guardians on a discrepancy.
- `app/services/incident_responses.py` and `app/services/inspection_responses.py` flatten the related route/bus/driver summaries.
- The administrator Safety centre, driver Safety tab and inspection checklist share `src/services/incidents.ts` and `src/services/inspections.ts`. KPI tiles use the shared design components and the driver page only shows completed trips owned by that driver.
- No schema migration was needed: the `incidents` and `bus_inspections` models, foreign keys and the unique inspection-per-trip constraint already existed in the initial schema.

## Operational reports

```
Admin Reports ──> /api/reports/overview
              ──> /api/reports/trips ─────┐
              ──> /api/reports/incidents  ├──> read-only SQL projections ──> SQLite
              ──> /api/reports/attendance ┘
Driver History ─> /api/reports/trips (trip_query_for scope)
Guardian History> /api/reports/children (active assignments for linked children)
```

- `app/api/reports.py` contains only read queries. It reuses `require_trip_reader`/`trip_query_for` for trip history, `guardian_profile_for` for the guardian's linked children and `require_roles(UserRole.ADMIN)` for school-wide aggregates.
- Date filters are inclusive calendar dates converted to a half-open datetime range (`start <= timestamp < end`), with a 422 guard when `since > until`.
- Trip history batches event and assignment lookups for the page of trips instead of querying per row: `_event_totals` groups valid non-void events by trip/type, and `_expected_passengers` counts active assignments matching each trip's route, bus and date.
- Overview combines independent aggregate queries for record totals, status/type buckets, event counts and inspection coverage. Attendance groups valid events by student; guardian history groups journeys per linked child and derives `pending`/`boarded`/`exited` from event presence.
- The frontend **Reports** screen calls four endpoints in parallel and re-fetches when the date range changes; driver and guardian **History** screens use the trip/children feeds. All KPI and list components use the shared design system.
- Reports add no tables or migrations. The deliberate approximation is documented in the UI and API docs: expected passengers and child history use **current active assignments**, not a historical snapshot.

## Data integrity decisions

- Enums are stored as their **values** (`active`, `boarding`, `rfid`, …) using portable SQLAlchemy `Enum` types with CHECK constraints.
- Foreign keys use explicit `ON DELETE` behaviour (`CASCADE`, `RESTRICT`, `SET NULL`).
- Unique constraints prevent duplicate stop order, duplicate bus/driver assignments, duplicate RFID card UIDs and duplicate boarding/exiting events per student per trip.
- Coordinate columns have range CHECK constraints, including GPS latitude/longitude and non-negative accuracy; GPS rows carry an explicit `source` enum.
- `device_events.payload` uses SQLAlchemy JSON (TEXT on SQLite, JSON/JSONB on PostgreSQL).
- `devices.device_id` is unique, `devices.bus_id` is unique when set (one registered unit per bus), and tokens are stored only as a 64-character SHA-256 hash.

## Database portability

SQLite is the default and needs no server, which keeps local development simple.
`Settings.is_sqlite` centralises the SQLite-specific engine arguments (thread
check, foreign-key pragma and WAL). Setting `DATABASE_URL` to a PostgreSQL URL
switches SQLAlchemy and Alembic to PostgreSQL; models and business logic are
unchanged. This path is used for free hosted deployments (Render + Neon) and has
been validated against a real PostgreSQL server: migrations apply cleanly, there
is no schema drift, and the admin/parent flows and reports work.
