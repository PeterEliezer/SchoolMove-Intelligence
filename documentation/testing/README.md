# Testing

Latest verified totals: **110 backend tests passed**, **67 frontend tests passed across 14 files**, `alembic check` reported no schema drift, and `npm run build` succeeded.

## Commands

```powershell
cd C:\Users\LENOVO\SchoolMove_Intelligence\backend
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\alembic.exe check

cd ..\frontend
npm test
npm run build
```

## Backend coverage

- `GET /api/health` returns HTTP 200 with `status: ok` and SQLite backend details; `/health` alias works, and `hardware_connected`/`devices_online` reflect heartbeat state.
- `/api/health` is present in the OpenAPI schema and Swagger docs are served at `/docs`.
- Settings default to SQLite.
- `GET /api/meta` reports the application version and module availability/status (all modules, including hardware, are available).
- Password hashes are bcrypt, salted, never contain the plaintext, and verify correctly.
- JSON and OAuth2 form login issue tokens containing the user id and role.
- Unknown users, wrong passwords and inactive accounts all return the same 401 message.
- `GET /api/auth/me` requires a valid token; malformed, expired, wrong-type and deleted-user tokens are rejected.
- `/api/users` is administrator-only (401 without a token, 403 for driver/guardian); admins can list and create users, duplicates return 409, and created users can sign in.
- Student CRUD: creation normalizes codes, rejects duplicates and future birth dates, supports `q`/`status`/pagination, and updates/deletes existing records.
- Guardian CRUD: creation, search, update and delete behave consistently, including linked student summaries in responses.
- Guardian linking: primary-flag replacement, duplicate-link 409, listing and unlinking are covered.
- Access scoping: admins see all students, guardians see only children linked to their `user_id`, drivers get 403, and anonymous callers get 401.
- `GET /api/guardians/me` returns the caller's guardian profile or 404 when no profile is linked.
- Deleting a record referenced by RFID cards, trips or events returns 409 and preserves referential integrity.
- Bus CRUD: registration/device uniqueness, capacity validation, search/status/pagination and 409 when trips reference a bus.
- Driver CRUD: driver-role user validation, unique codes, own-profile endpoint, search/status/pagination and 409 when trips reference a driver.
- Bus-driver assignments: create, duplicate 409, listing and removal.
- Route CRUD: unique names, search/status/pagination, ordered stops, coordinate/sequence validation, active student count and 409 when trips reference a route.
- Stop updates/deletes, including 409 when a stop is used by a student transport assignment.
- Fleet scoping: admins see all, drivers see only assigned buses/active routes, guardians see only buses/routes used by their children, and driver records are 403 for guardians.
- Transport assignments: nested student/route/bus/stop responses, `q`/`status`/`student_id`/`route_id`/`bus_id` filters, pagination and route `student_count` updates.
- Assignment validation: missing references, stops from another route, active duplicates (409) and inactive history rows.
- Assignment updates: nullable bus/stops, duplicate protection on reactivation, route switching with route-specific stops and 404 for unknown ids.
- Assignment deletion and role scopes: admins manage all rows, guardians see only linked children, drivers get 403, and anonymous callers get 401.
- Trip scheduling: nested route/bus/driver responses, `q`/`status`/`trip_type`/`driver_id`/`route_id`/`bus_id` filters, pagination and reference validation.
- Trip updates: rescheduling/reassignment, extra/status fields and explicit nulls rejected, active reassignment conflict (409), and 404 for unknown ids.
- Trip lifecycle: scheduled/delayed -> active -> completed, delay/cancel paths, illegal transitions (409) and the active bus/driver conflict guard.
- Trip role scopes: admins manage all trips, drivers manage only their own, guardians see only linked children's routes, and anonymous callers get 401.
- RFID card CRUD: nested student summaries, `q`/`status`/`student_id` filters, pagination, UID normalisation (case and separators) and student reference validation.
- RFID validation: blank/non-hex/extra fields rejected, global UID uniqueness (409), one active card per student (409) and replacement after disabling.
- RFID status bookkeeping: `pending` clears timestamps, `enrolled` stamps `assigned_at`, and `disabled` preserves the original assignment time.
- RFID role scopes: admins manage every card, guardians see only linked children, drivers get 403 and anonymous callers get 401; null UID/status updates are rejected.
- Boarding/exiting lifecycle: manual manifestation, duplicate 409s, board-before-exit ordering, corrections, voiding and the boarding-void guard against an active exiting record.
- Boarding validation: active-trip requirement, missing/unassigned students (422), bus/route assignment matching, coordinate ranges and rejection of extra payloads such as card secrets.
- RFID boarding verification: an `enrolled` card is required for `verification_method=rfid`, disabled cards are rejected and the verification method can change after recording.
- Boarding role scopes: admins manage all events, drivers see/manage only their own trips (404 elsewhere), guardians read linked children's events and manifest but receive 403 on writes, and anonymous callers get 401.
- Manifest reconciliation: bus/effective-date filtering, duplicate assignment collapse, void-event exclusion and expected/boarded/exited counts.
- GPS ingestion: default `manual` source, explicit `simulation`/`device` sources, nested bus/trip summaries, optional trip, coordinate/accuracy validation and a five-minute future timestamp guard.
- GPS history and map reads: `bus_id`/`trip_id`/`source`/`since`/`until` filters, newest-first pagination, latest-per-bus windowing, oldest-first trip tracks and 404 for unknown positions.
- GPS role scopes: admins see/write all, drivers see/write only assigned buses/trips (403 elsewhere), guardians read only buses linked to their children, and anonymous callers get 401.
- Device provisioning: administrator JWT or `X-Provisioning-Key`, unique device ids, one device per bus, and rejection of unauthenticated registration.
- Device tokens: uniqueness, SHA-256 storage (no raw token in the database), rotation invalidating the old token, and deactivation blocking further requests.
- Device heartbeat: updates `last_seen_at`/firmware, returns the active trip, and drives `hardware_connected`/`devices_online` until the timeout expires.
- Device GPS: derives the bus from the token, stores `source=device`, rejects an extra `source` field, validates coordinates/timestamps and active-trip association, and refuses devices without a bus.
- Device RFID events: resolves the card UID to a student, records boarding/exiting through the same service as manual events, boards on the first `auto` scan and exits on the second, is idempotent by `event_id`, and rejects unknown cards, missing active trips and assignment mismatches.
- Device roster and trip button: the roster lists active enrolled cards for the device bus with guardian contact, trip start is idempotent, and completion is refused (409) while students remain onboard.
- Notification fan-out: manual administrator messages reach every guardian linked to a student, and boarding, trip delay and incident flows create simulated rows automatically.
- Notification inbox: guardian-only scoping, driver 403, unread filtering, per-row read/unread toggling, read-all counts and validation when a student has no guardian.
- Incident lifecycle: report/triage/list/detail, guardian visibility, driver ownership checks, unknown/mismatched trip-bus validation and null-update rejection.
- Inspection lifecycle: completed-trip requirement, one-per-trip conflict, assigned-driver ownership, discrepancy notification, filters, correction and null-notes rejection.
- Report overview: record/status/type totals, boarding and inspection coverage, date filtering and administrator-only access.
- Report trip history: role scoping for administrators, the assigned driver, another driver and a guardian, with expected/boarded/exited counts and inspection flags.
- Report incidents and attendance: status/type breakdowns, per-student grouping and administrator-only denial.
- Guardian child history: linked children, journey counts, boarding/exiting timestamps and `pending`/`boarded`/`exited` states, plus driver 403.
- `alembic check` reports no schema drift.

Tests override `get_db` with an isolated in-memory SQLite database, so the development `schoolmove.db` is never modified. A reusable `bearer_token` fixture supplies role-specific tokens.

## Frontend coverage

- Foundation screen renders connected and error states using a mocked health response.
- Login screen submits credentials, opens the workspace for the returned role (`guardian` -> `/parent`), shows a clear 401 message, and displays the connected service version.
- Role layouts render the administrator sidebar and driver/parent bottom navigation, and administrator navigation reaches the real reports, live-map and students screens instead of placeholders.
- Admin students screen creates students, confirms deletion in two steps, and links a guardian from an expanded row.
- Admin guardians screen creates guardians and displays their linked students.
- Parent children screen renders only the mocked scoped API result and shows an empty state when no children are linked.
- Admin fleet, driver and route screens create records, show scoped lists, manage driver links and ordered stops, and confirm deletes in two steps.
- Driver home shows assigned buses from the scoped API with loading/error/empty states.
- Admin assignments screen lists and creates assignments, reloads stops when the route changes and confirms deletes in two steps.
- Parent children cards show guardian-scoped route, bus and stop details without hiding the child list when assignment loading fails.
- Admin trips screen lists nested trip details, schedules trips from the form and starts a scheduled trip in one click.
- Driver trip workspace shows only scoped trips with lifecycle actions, and driver home highlights the active trip.
- Admin RFID screen lists card UID/status metadata, links a card from the form, confirms deletion in two steps and shows the privacy notice.
- Parent child cards show guardian-scoped RFID card metadata and keep the child list visible when card loading fails.
- Admin boarding screen lists events with verification metadata, records manual events, and voids in two steps.
- Driver passengers screen loads the active trip manifest and records boarding for a pending passenger.
- Admin live map shows latest bus positions with source labels and the SIMULATION MODE/hardware-not-connected notice, switches to DEVICE GPS ACTIVE from health, and records a simulated position from the form.
- Parent bus map shows guardian-scoped positions, source labels and an honest empty state when nothing has been reported.
- Hardware status banner reports live devices only when `/api/health` returns a recent heartbeat, and names the online count.
- Administrator safety centre triages an incident and audits inspections; the driver safety tab reports an incident and records an end-of-trip inspection from the checklist.
- Administrator reports render trip/incident/attendance data and request 7/30-day presets; driver history shows trip KPIs and inspection backlog; guardian history shows each child's journeys and boarding state.
- Guardian alerts show unread state, per-row read and mark-all-read; the administrator notification centre lists the simulated delivery log.
- Admin overview and parent home use real API counts/lists rather than hardcoded values.
- Vitest cleanup runs after each test to prevent jsdom DOM from leaking between cases.

Frontend tests mock the Axios layer; they verify UI behaviour and API contract usage, not a live backend round trip. Leaflet is mocked in page tests, so map rendering itself is verified by the production build rather than in jsdom.

## Hosted PostgreSQL validation

The automated suite runs on an isolated in-memory SQLite database. The hosted path
uses PostgreSQL (Neon/Render) instead. Against a real PostgreSQL server,
`alembic upgrade head` applied the initial schema, `alembic check` reported no
drift, `/api/health` reported `backend: postgresql`, and admin/parent smoke flows
(login, fleet, trips, students, reports, children, notifications and latest GPS
positions) returned 200/201.

## Not yet tested

GPS ingestion, latest-per-bus, trip tracks, notifications, incidents, inspections, reports, RFID cards and the authenticated device API (including roster, trip start/complete and idempotency) are covered. Still untested automatically: physical ESP32/RC522/GPS/SIM800L/LCD hardware, firmware compilation and flashing, Wi-Fi behaviour around flashing, Node-RED flow execution against a live broker, external e-mail/Telegram/SMS delivery and a full hosted device round trip. Guardian self-service edits are intentionally not exposed.
