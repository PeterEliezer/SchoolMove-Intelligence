# API documentation

Interactive Swagger UI: http://127.0.0.1:8000/docs
OpenAPI JSON: http://127.0.0.1:8000/openapi.json

## Implemented endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | public | API status, app version and SQLite connection check |
| GET | `/api/meta` | public | Application version and module availability |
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
| GET | `/api/transport-assignments` | admin or guardian | Paginated assignment list (`q`, `status`, `student_id`, `route_id`, `bus_id`, `limit`, `offset`), scoped by role |
| POST | `/api/transport-assignments` | admin | Assign a student to a route, bus and stops |
| GET | `/api/transport-assignments/{id}` | admin or guardian | Assignment details with nested student, route, bus and stops |
| PATCH | `/api/transport-assignments/{id}` | admin | Update an assignment |
| DELETE | `/api/transport-assignments/{id}` | admin | Remove an assignment |
| GET | `/api/rfid-cards` | admin or guardian | Paginated card list (`q`, `status`, `student_id`, `limit`, `offset`), scoped by role |
| POST | `/api/rfid-cards` | admin | Link one card UID to a student |
| GET | `/api/rfid-cards/{id}` | admin or guardian | Card details with a student summary (guardians see only linked children) |
| PATCH | `/api/rfid-cards/{id}` | admin | Replace the UID/label or change the card status |
| DELETE | `/api/rfid-cards/{id}` | admin | Delete a card link |
| GET | `/api/boarding-events` | admin, driver or guardian | Paginated event list (`q`, `event_type`, `status`, `trip_id`, `student_id`, `limit`, `offset`), scoped by role |
| GET | `/api/boarding-events/{id}` | admin, driver or guardian | Event details with student and trip summaries (scoped by role) |
| POST | `/api/events/boarding` | admin or assigned driver | Record a boarding event on an active trip |
| POST | `/api/events/exiting` | admin or assigned driver | Record an exiting event after boarding |
| PATCH | `/api/boarding-events/{id}` | admin or assigned driver | Correct or void an event (student/trip/type immutable) |
| GET | `/api/trips/{id}/passengers` | admin, driver or guardian | Trip passenger manifest with boarded/exited reconciliation |
| GET | `/api/gps-positions` | admin, driver or guardian | Paginated GPS history (`bus_id`, `trip_id`, `source`, `since`, `until`, `limit`, `offset`), scoped by role |
| POST | `/api/gps-positions` | admin or assigned driver | Record a position with an explicit source (`device`, `simulation`, `manual`) |
| GET | `/api/gps-positions/latest` | admin, driver or guardian | Latest position per visible bus |
| GET | `/api/gps-positions/{id}` | admin, driver or guardian | GPS position details (scoped by role) |
| GET | `/api/trips/{id}/track` | admin, driver or guardian | Ordered GPS track for a trip (scoped by role) |
| GET | `/api/trips` | admin, driver or guardian | Paginated trip list (`q`, `status`, `trip_type`, `driver_id`, `route_id`, `bus_id`, `limit`, `offset`), scoped by role |
| POST | `/api/trips` | admin | Schedule a trip |
| GET | `/api/trips/{id}` | admin, driver or guardian | Trip details (scoped by role) |
| PATCH | `/api/trips/{id}` | admin | Reschedule or reassign a trip |
| DELETE | `/api/trips/{id}` | admin | Delete an unreferenced trip |
| POST | `/api/trips/{id}/start` | admin or assigned driver | Start a scheduled/delayed trip |
| POST | `/api/trips/{id}/complete` | admin or assigned driver | Complete an active trip |
| POST | `/api/trips/{id}/delay` | admin or assigned driver | Mark a scheduled trip delayed |
| POST | `/api/trips/{id}/cancel` | admin or assigned driver | Cancel a scheduled/delayed trip |
| GET | `/api/incidents` | admin, driver or guardian | Paginated incident log (`q`, `incident_type`, `status`, `trip_id`, `bus_id`, `driver_id`, `limit`, `offset`), scoped by role |
| POST | `/api/incidents` | admin or appropriate driver | Report an incident against a trip, a bus, or neither |
| GET | `/api/incidents/{id}` | admin, driver or guardian | Incident details (scoped by role) |
| PATCH | `/api/incidents/{id}` | admin | Triage status and description |
| GET | `/api/inspections` | admin or driver | Paginated inspections (`trip_id`, `driver_id`, `discrepancy_reported`, `limit`, `offset`), scoped by role |
| GET | `/api/inspections/{id}` | admin or driver | Inspection details (scoped by role) |
| PATCH | `/api/inspections/{id}` | admin or assigned driver | Correct an inspection |
| GET | `/api/trips/{id}/inspection` | admin or assigned driver | End-of-trip inspection for a trip |
| POST | `/api/trips/{id}/inspection` | admin or assigned driver | Record an inspection after the trip is completed |
| GET | `/api/notifications` | admin or guardian | Notification log/inbox (`notification_type`, `student_id`, `trip_id`, `unread`, `limit`, `offset`), scoped by role |
| POST | `/api/notifications` | admin | Message every guardian linked to a student |
| POST | `/api/notifications/read-all` | admin or guardian | Mark every visible notification read |
| GET | `/api/notifications/{id}` | admin or guardian | Notification details (scoped by role) |
| PATCH | `/api/notifications/{id}` | admin or guardian | Mark a notification read or unread |
| GET | `/api/reports/overview` | admin | School-wide totals, trip status, incident breakdown and attendance summary (`since`, `until`) |
| GET | `/api/reports/trips` | admin, driver or guardian | Paginated trip history (`status`, `route_id`, `bus_id`, `driver_id`, `since`, `until`, `limit`, `offset`), scoped by role |
| GET | `/api/reports/incidents` | admin | Incident totals and type/status breakdowns (`since`, `until`) |
| GET | `/api/reports/attendance` | admin | Per-student boarding/exiting activity (`route_id`, `bus_id`, `since`, `until`, `limit`, `offset`) |
| GET | `/api/reports/children` | guardian | Per-child journey history with boarding state (`since`, `until`, `limit`) |
| POST | `/api/devices/register` | admin or provisioning key | Provision a device; returns the `smd_...` token once |
| GET | `/api/devices` | admin | List devices, assignment and online state (`limit`, `offset`) |
| PATCH | `/api/devices/{device_id}` | admin | Rename, reassign to a bus, activate/deactivate |
| POST | `/api/devices/{device_id}/token` | admin | Rotate the device token; the old one stops immediately |
| POST | `/api/devices/heartbeat` | device token | Liveness ping; returns bus and active trip |
| GET | `/api/devices/status` | device token | Device self-check: assignment, active trip, last heartbeat |
| POST | `/api/devices/gps` | device token | Record a position as `source=device` |
| POST | `/api/devices/rfid-event` | device token | Resolve a card UID through shared boarding logic; idempotent by `event_id` |
| GET | `/api/devices/roster` | device token | Active RFID roster for offline card checks |
| POST | `/api/devices/trips/start` | device token | Start the bus's next scheduled trip |
| POST | `/api/devices/trips/{id}/complete` | device token | Complete a trip only when no students are onboard |
| GET | `/api/buses` | admin, driver or guardian | Paginated bus list (`q`, `status`, `limit`, `offset`), scoped by role |
| POST | `/api/buses` | admin | Register a bus |
| GET | `/api/buses/{id}` | admin, driver or guardian | Bus details with assigned drivers |
| PATCH | `/api/buses/{id}` | admin | Update a bus |
| DELETE | `/api/buses/{id}` | admin | Delete an unreferenced bus |
| GET | `/api/buses/{id}/drivers` | admin or driver | Drivers assigned to a bus |
| POST | `/api/buses/{id}/drivers` | admin | Assign a driver (`driver_id`, `effective_date`, `status`) |
| DELETE | `/api/buses/{id}/drivers/{driver_id}` | admin | Remove a driver assignment |
| GET | `/api/drivers/me` | driver | Own driver profile with assigned buses (404 if none linked) |
| GET | `/api/drivers` | admin or driver | Paginated driver list, scoped by role |
| POST | `/api/drivers` | admin | Register a driver (requires a driver-role user account) |
| GET | `/api/drivers/{id}` | admin or driver | Driver details (drivers see only themselves) |
| PATCH | `/api/drivers/{id}` | admin | Update a driver |
| DELETE | `/api/drivers/{id}` | admin | Delete an unreferenced driver |
| GET | `/api/routes` | admin, driver or guardian | Paginated route list (`q`, `status`, `limit`, `offset`), scoped by role |
| POST | `/api/routes` | admin | Create a route |
| GET | `/api/routes/{id}` | admin, driver or guardian | Route details with ordered stops and active student count |
| PATCH | `/api/routes/{id}` | admin | Update a route |
| DELETE | `/api/routes/{id}` | admin | Delete a route with no trips |
| GET | `/api/routes/{id}/stops` | admin, driver or guardian | Ordered stops on a route |
| POST | `/api/routes/{id}/stops` | admin | Add a stop (`name`, `latitude`, `longitude`, `sequence_number`) |
| PATCH | `/api/stops/{id}` | admin | Update a stop |
| DELETE | `/api/stops/{id}` | admin | Delete an unused stop |
| GET | `/health` | public | Convenience alias (hidden from OpenAPI) |
| GET | `/docs` | public | Swagger UI |
| GET | `/openapi.json` | public | OpenAPI schema |

Example health response:

```json
{
  "status": "ok",
  "app": "SchoolMove Intelligence API",
  "version": "1.0.0",
  "timestamp": "2026-12-02T12:00:00.000000Z",
  "database": {
    "status": "ok",
    "backend": "sqlite",
    "detail": "connection verified"
  },
  "hardware_connected": false,
  "devices_online": 0
}
```

## Authentication

Sign in with JSON:

```http
POST /api/auth/login
Content-Type: application/json

{ "username": "admin", "password": "<admin-password>" }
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
| `admin` | `/admin` | all administrator modules; all people, assignment, fleet, trip, RFID, boarding, GPS, notification, incident and inspection reads and writes |
| `driver` | `/driver` | own driver profile, buses assigned to them, all active routes, own trips and their boarding/exiting events, GPS positions for assigned buses/trips, own incidents and inspections; no people, assignment, RFID, driver-list or notification-inbox access (403) |
| `guardian` | `/parent` | own guardian profile, only linked children, their transport assignments, RFID card metadata, boarding events, buses/routes/trips/GPS positions used by those children, plus their own notification inbox and linked-child incidents; no driver records (403) |

A guardian without a matching `guardians` row sees empty student/assignment/bus/route/RFID/boarding/GPS/notification lists. A driver receives HTTP 403 for people, assignment, RFID, driver-list and notification-inbox endpoints. Requests without a token receive HTTP 401. All people, assignment, fleet, RFID, incident-triage and inspection-correction writes require the `admin` role; boarding events, inspections and incident reports also allow the relevant assigned driver. GPS writes require the `admin` role or the driver assigned to the selected bus/trip. Reports are read-only: school-wide overview/attendance/incident reports are administrator-only, trip history follows the normal trip reader scope, and child history is guardian-only.

## Students and guardians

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

Each student response includes its guardian links; each guardian response includes linked student summaries. Deleting a record referenced by RFID cards, trips or events returns 409 rather than breaking referential integrity.

## Fleet, drivers and routes

Register a bus and assign a driver:

```http
POST /api/buses
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "registration_number": "bus-001", "name": "Blue bus", "capacity": 40, "device_id": "esp32-001" }
POST /api/buses/1/drivers
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "driver_id": 1, "effective_date": "2026-11-30", "status": "active" }
```

`registration_number` and `device_id` are trimmed/upper-cased and must be unique (409). `capacity` must be between 1 and 200 (422). A driver profile requires a user whose role is `driver` and who has no existing profile (422 or 409); `driver_code` is normalised and unique.

Create a route with ordered stops:

```http
POST /api/routes
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "name": "Musanze loop", "description": "Town circuit" }
POST /api/routes/1/stops
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "name": "School gate", "latitude": -1.503, "longitude": 29.65, "sequence_number": 1 }
```

Stop coordinates are range-checked (422) and `sequence_number` must be unique per route (409). Routes are returned with stops sorted by sequence and an `active student_count` derived from `student_transport_assignments`. Deleting a bus, driver or route referenced by a trip returns 409; deleting a stop used by a transport assignment returns 409.

Read scoping mirrors the people endpoints: admins see all buses/drivers/routes; drivers see only buses assigned to them plus active routes; guardians see only buses and routes linked to their children through active transport assignments.

List responses use `{ items, total, limit, offset }` for buses, drivers and routes; nested driver/stop lists are plain arrays.

## Student transport assignments

Assign a student to a route, optionally with a bus and pickup/dropoff stops:

```http
POST /api/transport-assignments
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "student_id": 1,
  "route_id": 1,
  "bus_id": 1,
  "pickup_stop_id": 1,
  "dropoff_stop_id": 2,
  "effective_date": "2026-11-30",
  "status": "active"
}
```

Responses include nested `student`, `route`, `bus`, `pickup_stop` and `dropoff_stop` summaries (nullable for optional links). Referenced students, routes, buses and stops must exist (422), and both stops must belong to the selected route (422). Only one active assignment is allowed per student/route/effective date (409); inactive history rows are allowed. List responses use `{ items, total, limit, offset }` and support `q` across student/route/bus names plus `status`, `student_id`, `route_id` and `bus_id` filters.

Admins see all assignments; guardians see only assignments for students linked through `StudentGuardian`; drivers receive 403. Updates revalidate all references, so changing a route requires stops from that route. Deleting an assignment is allowed and immediately removes it from route `student_count` and guardian bus/route scoping.

## Trips

Schedule a trip by joining an existing route, bus and driver:

```http
POST /api/trips
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "route_id": 1,
  "bus_id": 1,
  "driver_id": 1,
  "trip_type": "morning",
  "scheduled_start": "2026-12-20T10:30:00"
}
```

Responses include nested `route`, `bus` and `driver` summaries plus `status`, `scheduled_start`, `actual_start`, `actual_end` and `created_at`. Referenced route/bus/driver ids must exist (422). `PATCH` changes only scheduling/reassignment fields; status cannot be set through create or update. List responses use `{ items, total, limit, offset }` and support `q` across route, bus, driver code and driver username plus the status/type/id filters listed in the endpoint table.

Lifecycle actions are separate POST endpoints. `start` accepts `scheduled` or `delayed`, sets `actual_start`, and returns 409 if the bus or driver already has another active trip. `complete` accepts only `active` and sets `actual_end`. `delay` accepts only `scheduled`; `cancel` accepts `scheduled` or `delayed`. Illegal transitions return 409. Admins may perform every action; drivers may act only on trips assigned to their profile. Guardians may read trips whose route is used by an active assignment for a linked child, but may not perform lifecycle actions.

## RFID cards

One card UID maps to exactly one student. Only the UID, an optional label and the
status are stored; there is no card secret or biometric data:

```http
POST /api/rfid-cards
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "student_id": 1,
  "uid": "A1B2C3D4",
  "label": "Blue school card",
  "status": "enrolled"
}
```

UIDs are trimmed, upper-cased and stripped of `:`, `-`, `_` and spaces, so
`a1:b2:c3:d4` and `A1B2C3D4` are the same card. The UID must be 4-32 hexadecimal
characters, unique across all cards (409), and `student_id` must reference a
student (422). A student may have only one `enrolled` card at a time (409);
disable the old card before linking a new one. Extra fields are rejected (422).
Responses include a nested `student` summary plus `status`, `assigned_at` and
`disabled_at`. `student_id` cannot be changed after creation.

`PATCH` accepts `uid`, `label` and `status`; explicit nulls for `uid` or `status`
return 422. `pending` clears both timestamps, `enrolled` stamps `assigned_at`
once and clears `disabled_at`, and `disabled` stamps `disabled_at` without
losing `assigned_at`.

List responses use `{ items, total, limit, offset }` and support `q` across
student names/codes and card UIDs/labels plus `status` and `student_id` filters.
Admins see all cards, guardians see only cards for linked children, drivers
receive 403, and anonymous callers receive 401.

## Boarding and exiting events

Record a boarding or exiting event; the trip supplies the bus:

```http
POST /api/events/boarding
Authorization: Bearer <admin_or_assigned_driver_token>
Content-Type: application/json

{
  "student_id": 1,
  "trip_id": 1,
  "verification_method": "manual",
  "device_id": null,
  "latitude": -1.503,
  "longitude": 29.65
}
```

Events require an `active` trip (409 otherwise). The student must have an active transport assignment on the trip's route and either the trip's bus or no bus (422). `verification_method` defaults to `manual`; `rfid` requires an `enrolled` RFID card for the student (422). Card UIDs and biometric data are not accepted on this endpoint; the device API resolves the UID. `bus_id` and `event_timestamp` are derived on the server.

A student may have at most one boarding and one exiting record per trip (409 on a duplicate), and an exiting event requires a non-void boarding record first. `PATCH /api/boarding-events/{id}` accepts `verification_method`, `device_id`, `latitude`, `longitude` and `status` (`recorded`, `corrected`, `void`); the student, trip and event type cannot change. An active exiting record blocks voiding its boarding record until the exiting record is voided.

List responses use `{ items, total, limit, offset }` with student and trip summaries and support `q` across student code/name, device ID, route name and bus registration plus `event_type`, `status`, `trip_id` and `student_id` filters. Admins see all events, drivers see events on their own trips, and guardians see events for linked children (read-only; writes return 403).

The manifest endpoint reconciles events against the trip's expected passengers:

```http
GET /api/trips/1/passengers
Authorization: Bearer <token>
```

Each item contains the student, assignment, pickup/dropoff stop, `boarding`/`exiting` events (or null) and a `state` of `pending`, `boarded` or `exited`, alongside `expected`, `boarded` and `exited` counts. Only active assignments effective on or before today, matching the trip's route and bus (or with no bus), are included; duplicate assignment history collapses to the newest per student. Void events are ignored. Manifest reads use the same role scoping as trip reads.

## GPS positions and fleet map

Record a position with an explicit source:

```http
POST /api/gps-positions
Authorization: Bearer <admin_or_assigned_driver_token>
Content-Type: application/json

{
  "bus_id": 1,
  "trip_id": 1,
  "latitude": -1.503,
  "longitude": 29.65,
  "accuracy": 4.5,
  "source": "simulation"
}
```

`source` is `device`, `simulation` or `manual` and defaults to `manual` for API writes. `trip_id` is optional; when supplied it must exist and belong to the selected `bus_id` (422). Latitude/longitude are range-checked, `accuracy` cannot be negative, and extra fields are rejected. `recorded_at` defaults to the current UTC time and may not be more than five minutes in the future (422). Responses include `id`, `bus_id`, `trip_id`, coordinates, `recorded_at`, `source`, `accuracy` and nested bus/trip summaries.

```http
GET /api/gps-positions?bus_id=1&source=simulation&since=2026-12-02T00:00:00
GET /api/gps-positions/latest
GET /api/gps-positions/1
GET /api/trips/1/track
```

History responses use `{ items, total, limit, offset }` and are ordered newest first; `/latest` returns one newest position per visible bus with a `count`, and the trip track is ordered oldest first. Admins see all positions. Drivers see positions for buses assigned to them and may write only for those buses/trips. Guardians see only positions for buses linked through active transport assignments for their children. Anonymous callers receive 401; unauthorized writes receive 403.

Authenticated device ingestion at `POST /api/devices/gps` is implemented. The bus comes from the device token, `source` is always `device`, and `source` is rejected as an extra field. Coordinates, accuracy and the five-minute future-timestamp guard are shared with the web endpoint. A device only appears online while its last authenticated heartbeat is newer than `DEVICE_HEARTBEAT_TIMEOUT_SECONDS`; `/api/health` exposes `hardware_connected` and `devices_online`.

## Devices

Devices provision once, then authenticate with an opaque token in the `X-Device-Token` header. Only the SHA-256 hash of the token is stored; the token is returned once at registration or rotation.

Register a device with an administrator login:

```http
POST /api/devices/register
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "device_id": "ESP32-BUS-001", "name": "Bus 1 vehicle unit", "bus_id": 1 }
```

Or with a deployment key, when `DEVICE_PROVISIONING_KEY` is configured:

```http
POST /api/devices/register
X-Provisioning-Key: <provisioning-key>
Content-Type: application/json

{ "device_id": "ESP32-BUS-001", "bus_id": 1 }
```

Response (`201`; the only time `token` is shown):

```json
{
  "id": 1,
  "device_id": "ESP32-BUS-001",
  "name": "Bus 1 vehicle unit",
  "bus_id": 1,
  "token": "smd_...",
  "token_type": "device",
  "created_at": "2026-01-01T00:00:00Z"
}
```

Device ids are unique. A `bus_id` may have only one registered device (409); it must reference an existing bus (422). `GET /api/devices` lists devices with `online`, `firmware_version` and `last_seen_at` and never returns the token or its hash. `PATCH` accepts `name`, `bus_id` and `is_active`; `POST /api/devices/{device_id}/token` returns a new token and invalidates the old one.

Heartbeat, GPS, roster, RFID and trip requests all require `X-Device-Token`. An unknown token, a deactivated device or a rotated token returns 401.

```http
POST /api/devices/heartbeat
X-Device-Token: smd_...
Content-Type: application/json

{ "firmware_version": "0.1.0" }
```

The heartbeat updates `last_seen_at`, stores the firmware version and returns `server_time`, `bus_id`, `bus_registration_number`, `active_trip` (or null) and `heartbeat_interval_seconds`.

```http
POST /api/devices/gps
X-Device-Token: smd_...
Content-Type: application/json

{ "latitude": -1.4995, "longitude": 29.634, "accuracy": 6.5 }
```

The device must be assigned to a bus (409 otherwise). `trip_id` is optional and must belong to that bus (422); without it, the bus's active trip is attached when one exists. The stored row has `source=device` and appears in the normal history, latest-per-bus and trip-track reads.

```http
GET /api/devices/roster
X-Device-Token: smd_...
```

Returns every `enrolled` card for a student with an active assignment on the
device's bus (or a bus-neutral assignment), with the student code, name, class
and primary guardian phone/e-mail. The ESP32 caches this list in LittleFS so
unknown-card rejection works offline. Refresh it at boot and every 15 minutes.

```http
POST /api/devices/rfid-event
X-Device-Token: smd_...
Content-Type: application/json

{
  "event_id": "ESP32-BUS-001-1a2b3c4d-9f8e7d6c",
  "rfid_uid": "A1B2C3D4",
  "event_type": "boarding",
  "trip_id": 12,
  "recorded_at": "2026-12-14T06:12:33Z",
  "latitude": -1.4995,
  "longitude": 29.634,
  "gps_valid": true
}
```

The UID must be an `enrolled` card (404 otherwise). An active trip for the
device's bus is required (409 otherwise), unless the event carries the original
timestamp of a trip that has already completed — this allows a bus that stored
scans offline to sync after the driver completed the trip. `event_type` is
`boarding`, `exiting` or `auto` (default); `auto` boards on the first scan for
that student and trip and exits on the second. The shared boarding service
enforces assignment, ordering and duplicate rules.

`event_id` is generated on the ESP32 before the event is stored locally. It is
unique in the database: a retried POST returns the original event with HTTP 200
and `idempotent: true` instead of creating a duplicate. Coordinates are stored
only when `gps_valid` is true. The response includes `event_type`, `student_id`,
`trip_id`, `onboard_count`, `student_name`, primary `guardian_email` /
`guardian_phone` (for Node-RED notifications) and the full boarding event.

```http
POST /api/devices/trips/start
X-Device-Token: smd_...
Content-Type: application/json

{ "recorded_at": "2026-12-14T06:00:00Z" }
```

Starts the bus's next `scheduled`/`delayed` trip. If the bus already has an
active trip, that trip is returned with `started: false` and
`idempotent: true`. No scheduled trip returns 409.

```http
POST /api/devices/trips/12/complete
X-Device-Token: smd_...
Content-Type: application/json

{ "remaining_onboard": 0, "recorded_at": "2026-12-14T07:10:00Z" }
```

Completes an active trip only when the backend's onboard count and the reported
`remaining_onboard` are both zero. Otherwise it returns 409 with
`detail.remaining_onboard`. The ESP32 already refuses locally when its own count
is above zero; the backend check protects against a faulty or modified device.

Sensitive student data must never be exposed to unauthorized roles or to device tokens.

## Guardian notifications

Notifications are created automatically for boarding/exiting events, trip start/complete/delay, incident reports and inspection discrepancies, or manually by an administrator:

```http
POST /api/notifications
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "student_id": 1,
  "notification_type": "delay",
  "message": "The morning bus is running ten minutes late.",
  "trip_id": 1
}
```

The response is a list containing one row per guardian linked to the student (422 when no guardian is linked or a reference is missing). Each row contains the message, `notification_type`, `delivery_status`, `created_at`, `read_at` and nested guardian/student/trip summaries.

```http
GET /api/notifications?unread=true
GET /api/notifications/1
PATCH /api/notifications/1   { "read": true }
POST /api/notifications/read-all
```

Generated rows always store `delivery_status=simulated` because no SMS, e-mail or push provider is connected; the UI states this explicitly. Administrators see all rows and guardians see only their own inbox; drivers receive 403. Guardians may only change their own read state, while administrators can read the full delivery log.

## Safety incidents and inspections

Report an incident against a trip, a bus, or neither:

```http
POST /api/incidents
Authorization: Bearer <admin_or_driver_token>
Content-Type: application/json

{
  "trip_id": 1,
  "bus_id": 1,
  "incident_type": "vehicle_breakdown",
  "description": "Hydraulic pressure loss near the school gate.",
  "latitude": -1.5,
  "longitude": 29.6
}
```

`incident_type` is one of `vehicle_breakdown`, `delayed_trip`, `accident`, `route_deviation`, `student_safety_concern`, `hardware_failure` or `other`; new rows start `open`. A supplied trip or bus must exist (422), and a bus supplied with a trip must belong to that trip (422). Drivers may report only against their own trip or an actively assigned bus; guardians may read incidents linked to their children but cannot report or triage. Reporting fan-outs simulated guardian notifications.

```http
GET /api/incidents?status=open&incident_type=vehicle_breakdown&trip_id=1
GET /api/incidents/1
PATCH /api/incidents/1   { "status": "investigating", "description": "Mechanic dispatched." }
```

List responses use `{ items, total, limit, offset }`; triage is administrator-only and accepts `status` (`open`, `investigating`, `resolved`, `closed`) and `description`.

After completing a trip, the assigned driver or an administrator records the inspection:

```http
POST /api/trips/1/inspection
Authorization: Bearer <admin_or_assigned_driver_token>
Content-Type: application/json

{
  "passenger_reconciled": true,
  "bus_physically_inspected": true,
  "discrepancy_reported": false,
  "notes": "Bus checked front to back."
}
```

The trip must be `completed` (409) and can have only one inspection (409). `GET /api/trips/1/inspection` returns 404 before it is recorded. `GET /api/inspections` supports `trip_id`, `driver_id` and `discrepancy_reported` filters; `PATCH /api/inspections/{id}` lets the assigned driver or an administrator correct the flags/notes. A reported discrepancy generates simulated guardian notifications for the trip's route and bus.

## Operational reports and history

All report endpoints accept inclusive `since`/`until` calendar dates and return HTTP 422 when `since` is later than `until`. Reports never write data; they are projections over trips, boarding events, incidents, inspections and transport assignments. Numeric `limit` values are capped at 100.

```http
GET /api/reports/overview?since=2026-12-01&until=2026-12-07   (admin)
GET /api/reports/trips?status=completed&route_id=1&limit=20  (admin, driver or guardian)
GET /api/reports/incidents?since=2026-12-01                  (admin)
GET /api/reports/attendance?bus_id=1                         (admin)
GET /api/reports/children?limit=20                           (guardian)
```

- `overview` returns record `totals`, `trips_by_status`, `incidents_by_type`, `incidents_by_status` and an `attendance` block with boarding/exiting counts, completed trips, trips with/missing inspections and inspections with a discrepancy.
- `trips` returns `{ items, total, limit, offset }`. Each item includes route/bus/driver labels, status, scheduled/actual times, `expected_passengers`, valid non-void `boarded`/`exited` counts and inspection state. It reuses the normal trip reader scope: admins see all, drivers see their own trips and guardians see trips for their children's routes and buses.
- `incidents` returns `total`, the four status counts and `by_type`/`by_status` dictionaries.
- `attendance` groups valid events by student and returns the student summary, distinct trip count, boarding/exiting counts and last event time, ordered by boarding activity.
- `children` returns one entry per linked child with `trips` and recent journey items; each item carries boarding/exiting timestamps and a `pending`/`boarded`/`exited` state.
- **Expected passengers and child history use current active assignments**, not a historical snapshot. Later assignment changes can therefore change the reported count for past trips.
- `overview`, `incidents` and `attendance` are administrator-only (403 for drivers/guardians); `trips` requires an authenticated trip reader; `children` is guardian-only.

## Not implemented

- refresh tokens, logout/revocation and password reset
- external notification delivery (SMS/e-mail/push); generated rows remain `simulated`

Future endpoints will use the same role-based dependencies and device credentials. Sensitive student data must never be exposed to unauthorized roles.
