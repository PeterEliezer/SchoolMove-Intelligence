# Vehicle unit, RFID and Node-RED

The vehicle unit is an **ESP32** with an **RC522 RFID reader**, an optional serial
**GPS** module, a **SIM800L** GSM modem for SMS, a 16x2 I2C LCD, three LED
colours, buzzers and one physical button. It identifies students by RFID card
UID only. There is no fingerprint sensor, no biometric template and no camera.

```text
RC522 RFID ─┐
Button ─────┤ ESP32 ── Wi-Fi HTTP ──> Node-RED ──> FastAPI ──> database
GPS (opt.) ─┘   │                        │
                ├─ LittleFS event queue  ├─ parent e-mail (SMTP)
                ├─ NVS trip/onboard      └─ Telegram admin alerts
                └─ GSM SMS queue ── SIM800L (SMS only, independent)
```

The firmware lives in [`hardware/esp32`](../../hardware/esp32). The Node-RED flow
is [`hardware/nodered/flows.json`](../../hardware/nodered/flows.json). A
no-hardware simulator is in [`hardware/simulator`](../../hardware/simulator).

---

## 1. Safety behaviour

| Situation | Firmware behaviour |
| --- | --- |
| Scan with no active trip | Reject: red LED, buzzer, `No active trip` on LCD. No event queued. |
| Card UID not in the cached roster | Reject: red LED, buzzer, `Unknown card`. No event queued. |
| Card held on the reader | One event per physical placement; it must leave the field before it is read again. |
| Known student, not onboard | Queue a `boarding` event, add to the local onboard set. |
| Known student, already onboard | Queue an `exiting` event, remove from the local onboard set. |
| Button, no active trip | Ask Node-RED/the backend to start the next scheduled trip. If the link is down, start locally with a provisional id and bind it on reconnect. |
| Button, active trip, students onboard | Refuse completion: red LED, buzzer, `N still onboard`. |
| Button, active trip, onboard count 0 | Ask the backend to complete the trip. If the link is down, mark the trip `CLOSING` and confirm the completion on reconnect. |
| ESP32 restart during a trip | Trip id, route, onboard set and any pending sync are reloaded from NVS. The trip is **never** auto-ended. |
| Wi-Fi or Node-RED down | Scanning continues; events stay in LittleFS and retry later. A trip started offline keeps working. |
| Offline trip reconnects | The backend trip id is adopted and queued events are re-keyed from the provisional id to it. |
| GPS has no fix | Event is stored with `gps_valid=false`; no coordinates are invented. |
| GPS fix available | A position is posted to `/api/devices/gps` every `GPS_SEND_INTERVAL_MS` (10 s). |
| SIM800L down | SMS stays in the GSM queue and retries; attendance is unaffected. |

The button never switches between boarding and drop-off modes. Direction is
derived from the student's local onboard state.

---

## 2. Wiring and pins

| Function | ESP32 pin | Config macro | Notes |
| --- | --- | --- | --- |
| RC522 SDA / SS | GPIO5 | `RFID_SS_PIN` | 3.3 V logic |
| RC522 RST | GPIO4 | `RFID_RST_PIN` | |
| RC522 SCK | GPIO25 | `RFID_SCK_PIN` | SPI |
| RC522 MISO | GPIO33 | `RFID_MISO_PIN` | SPI |
| RC522 MOSI | GPIO32 | `RFID_MOSI_PIN` | SPI |
| GPS TX -> ESP32 RX | GPIO16 | `GPS_RX_PIN` | UART2, 9600 baud |
| GPS RX <- ESP32 TX | GPIO17 | `GPS_TX_PIN` | optional |
| SIM800L TX -> ESP32 RX | GPIO26 | `GSM_RX_PIN` | UART1, 9600 baud |
| SIM800L RX <- ESP32 TX | GPIO27 | `GSM_TX_PIN` | |
| LCD SDA | GPIO21 | `LCD_SDA_PIN` | I2C, address `0x27` |
| LCD SCL | GPIO22 | `LCD_SCL_PIN` | |
| Green LEDs | GPIO13 | `LED_GREEN_PIN` | see parallel note |
| Red LEDs | GPIO14 | `LED_RED_PIN` | see parallel note |
| Yellow LEDs | GPIO18 | `LED_YELLOW_PIN` | see parallel note |
| Buzzer | GPIO19 | `BUZZER_PIN` | active buzzer |
| Second buzzer | GPIO23 | `BUZZER_ALT_PIN` | optional mirror |
| Trip button | GPIO34 | `BUTTON_PIN` | input-only; **external 10 kOhm pull-down required** |

Notes:

- **Three LEDs per colour.** The brief asks for three green, three red and three
  yellow LEDs but the board exposes one GPIO per colour. Wire the three
  same-colour LEDs in parallel, each with its own current-limiting resistor, to
  the one GPIO. The firmware treats them as one indicator.
- **GPIO34 is input-only** and has no internal bias. Fit an external pull-down so
  a released button reads LOW.
- **RC522 is 3.3 V only.** Do not feed it 5 V logic.
- **SIM800L power.** Use a separate 3.7-4.2 V supply rated for 2 A peaks (or a
  suitable buck with bulk capacitance) and a common ground. Powering it from the
  ESP32 3.3 V pin causes brown-outs and random resets. Keep the antenna away
  from the GPS antenna.
- All modules share ground. GPS and GSM logic are 3.3 V; check level shifting if
  a breakout has 5 V outputs.

---

## 3. Provision the device

1. Create a bus, route, students, guardians and at least one scheduled trip in
   the administrator app.
2. Link one RFID card per student on **Admin -> RFID cards**. The UID is the
   value printed by the reader, uppercase hexadecimal without separators, for
   example `A1B2C3D4`.
3. Register the vehicle unit. Either use an administrator JWT or set
   `DEVICE_PROVISIONING_KEY` in the backend `.env`:

   ```powershell
   $body = @{
     device_id = "ESP32-BUS-001"
     name = "Bus 1 vehicle unit"
     bus_id = 1
     firmware_version = "2.0.0"
   } | ConvertTo-Json
   Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/devices/register `
     -Headers @{ "X-Provisioning-Key" = "<key>" } `
     -ContentType "application/json" -Body $body
   ```

   The response contains `token` once. Treat it as a secret.

4. Copy `hardware/esp32/include/config.example.h` to `include/config.h` and set
   Wi-Fi, `NODERED_BASE_URL`, `DEVICE_ID` and `DEVICE_TOKEN`. `config.h` is
   git-ignored.
5. Install PlatformIO, then:

   ```powershell
   cd hardware\esp32
   pio run -t upload
   pio run -t uploadfs   # first flash, creates LittleFS
   pio device monitor
   ```

   `uploadfs` is only needed once, or after changing filesystem contents.
6. The unit fetches `/api/devices/roster`, shows `Roster cached: N card(s)` and
   then accepts scans.

Use the PC/server LAN IP for Node-RED, not `127.0.0.1`, because the ESP32
resolves the address itself. The ESP32 supports 2.4 GHz Wi-Fi only.

---

## 4. Node-RED gateway

### Install and import

```powershell
npm install -g --unsafe-perm node-red
npm install -g node-red-node-email
node-red
```

Open `http://127.0.0.1:1880`, use **Import**, and select
`hardware/nodered/flows.json`. Deploy.

Set environment variables before starting Node-RED (PowerShell example):

```powershell
$env:BACKEND_BASE_URL = "http://127.0.0.1:8000"
$env:TELEGRAM_BOT_TOKEN = "<bot token>"
$env:TELEGRAM_ADMIN_CHAT_ID = "<chat id>"
$env:EMERGENCY_WEBHOOK_TOKEN = "<long random value>"
node-red
```

Environment variables are read inside function nodes only. The **Parent email**
node (`node-red-node-email`) keeps its own SMTP settings and does **not** expand
`${...}` placeholders, so configure it in the editor once:

- Server, port and from address (for example `smtp.gmail.com`, `587`,
  `schoolmove@example.com`).
- SMTP username and password. Node-RED stores them in `flows_cred.json`, which is
  git-ignored.
- Leave **To** empty. In this node the *To* field doubles as the node label; a
  value there becomes the recipient of every message and stops the flow from
  addressing the guardian.

Also set `SMTP_HOST` in the Node-RED environment. The flow does not use its value
for the connection — it treats it as the "parent e-mail enabled" switch, so
nothing is queued for the mail node until it is set.

No password, bot token, Wi-Fi password or API secret is stored in `flows.json`.
Until SMTP is configured, scans, trips and Telegram alerts keep working and the
mail step is skipped instead of failing.

### Routes

| Method | Node-RED route | Behaviour |
| --- | --- | --- |
| `POST` | `/schoolmove/api/devices/*` | Proxies the path to `${BACKEND_BASE_URL}/api/devices/*`, forwards `X-Device-Token` and returns the backend status/body |
| `GET` | `/schoolmove/api/devices/*` | Same transparent proxy for device reads such as `/api/devices/roster` |
| `POST` | `/schoolmove/emergency` | Requires `X-Emergency-Token`; sends a Telegram admin alert |
| `GET` | `/schoolmove/status` | Reports Node-RED, backend health and the last device request/response |

The proxy branch builds:

- **Parent e-mail** on a successful `rfid-event` when the backend response has a
  `guardian_email`.
- **Telegram admin alert** on successful boarding/exiting, trip start and trip
  completion.
- **Emergency Telegram alert** for the emergency webhook.

The ESP32 points `NODERED_BASE_URL` at `http://<host>:1880/schoolmove`, so it
calls `/api/devices/rfid-event`, `/api/devices/roster`, and so on, and Node-RED
forwards them unchanged.

### Why HTTP instead of MQTT

The device traffic is low-volume request/response with an existing device token,
HTTP status codes and idempotent retries. HTTP through Node-RED provides all of
that with no extra broker. MQTT would add a broker, topic hierarchy, QoS/session
state and a second authentication scheme for little benefit in a single-school
pilot. Revisit MQTT only for large fleets or bandwidth-constrained telemetry.

---

## 5. Device API payloads

All device calls send `X-Device-Token: smd_...` unless noted. The ESP32 talks to
Node-RED, which forwards these same paths to FastAPI.

### Roster

`GET /api/devices/roster`

```json
{
  "generated_at": "2026-12-14T08:00:00",
  "total": 1,
  "cards": [
    {
      "uid": "A1B2C3D4",
      "student_id": 3,
      "student_code": "STU-003",
      "first_name": "Aline",
      "last_name": "Uwimana",
      "class_name": "P4",
      "guardian_phone": "+250788123456",
      "guardian_email": "guardian@example.test"
    }
  ]
}
```

### RFID scan

`POST /api/devices/rfid-event`

```json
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

`event_type` may be `boarding`, `exiting` or `auto`. The firmware sends the
direction derived from its local onboard set. `event_id` is generated before the
event is stored in LittleFS, so a retried POST returns the original event with
`idempotent: true` and HTTP 200.

Response:

```json
{
  "event_type": "boarding",
  "student_id": 3,
  "trip_id": 12,
  "onboard_count": 1,
  "idempotent": false,
  "student_name": "Aline Uwimana",
  "guardian_email": "guardian@example.test",
  "guardian_phone": "+250788123456",
  "event": {
    "id": 41,
    "student_id": 3,
    "trip_id": 12,
    "bus_id": 1,
    "event_type": "boarding",
    "event_timestamp": "2026-12-14T06:12:33",
    "verification_method": "rfid",
    "device_id": "ESP32-BUS-001",
    "status": "recorded"
  }
}
```

Non-retryable rejections:

| Status | Meaning |
| --- | --- |
| `404` | UID is not linked to an active student |
| `409` | No active trip for the bus (or the event is outside the trip window) |
| `422` | Student is not assigned to the trip's route/bus, or the payload is invalid |
| `401` | Device token is unknown, deactivated or rotated |

The firmware retries network errors, `408`, `429` and `5xx`; it copies other
rejections to `/rejected.ndjson` with the status and response body.

### Trip lifecycle

`POST /api/devices/trips/start`

```json
{ "recorded_at": "2026-12-14T06:00:00Z" }
```

Returns HTTP 200 with `{ "trip": { "id": 12, "route_name": "Morning Loop", ... }, "started": true, "idempotent": false }`.
If the bus already has an active trip, the existing trip is returned with
`started: false, idempotent: true`.

`POST /api/devices/trips/12/complete`

```json
{ "remaining_onboard": 0, "recorded_at": "2026-12-14T07:10:00Z" }
```

HTTP 200 completes the trip. If anyone is still onboard the backend returns
HTTP 409:

```json
{
  "detail": {
    "message": "Students are still onboard; trip completion rejected",
    "remaining_onboard": 2
  }
}
```

The firmware refuses locally before making the request when its own onboard
count is above zero, and still handles a backend 409 if the two disagree.

A trip started while the link is down keeps a provisional id in the reserved
`2 000 000 000` range. On reconnect the unit calls `/trips/start` again, adopts
the returned backend id and re-keys the queued events before sending them, so
the backend never sees a provisional id.

### GPS position

`POST /api/devices/gps`

```json
{
  "latitude": -1.4995,
  "longitude": 29.634,
  "accuracy": 6.5,
  "recorded_at": "2026-12-14T06:12:33Z",
  "trip_id": 12
}
```

Sent every `GPS_SEND_INTERVAL_MS` while a recent fix exists. `trip_id` is
omitted unless a bound trip is active; the backend then uses the bus's active
trip. Positions are stored with `source=device` and appear on the live map.

---

## 6. Offline queue and idempotency

- Each scan is written as one JSON line to `/events.ndjson` in LittleFS **before**
  any network call.
- The event contains a unique `event_id`, the UID, direction, trip id, optional
  ISO timestamp and optional GPS fix.
- The network task sends the oldest event first. A 2xx response removes it. A
  network error/5xx leaves it in place and retries with exponential backoff up
  to 60 seconds.
- The backend has a unique index on `boarding_events.client_event_id`, so a
  retry after a lost response cannot duplicate an attendance record.
- A permanent 4xx rejection is copied to `/rejected.ndjson` with the server
  response, then removed from the retry queue. The LCD/buzzer shows
  `Scan rejected by server`. This keeps an audit trail instead of silently
  losing or retrying forever.
- The SMS queue (`/sms.ndjson`) is independent. GSM retries the oldest message
  until the modem acknowledges `+CMGS`.
- The roster is cached at `/roster.json`, so unknown-card rejection still works
  after a restart without Wi-Fi. It refreshes every 15 minutes and at boot.
- An unknown card is rejected locally and copied to `/rejected.ndjson` as an
  `unknown_card` row (UID + timestamp) so an administrator can authorise it on
  the dashboard. It is never auto-registered and never sent to the backend.
- A trip started offline is persisted as `ACTIVE` with `bound=false` and a
  provisional id. It is bound on the next successful sync and its queued events
  are rewritten to the backend trip id before they are sent.
- An offline completion moves the trip to `CLOSING`. The unit finishes binding,
  drains the remaining events, then confirms the completion with the backend and
  returns to `IDLE`. Only one trip can be open at a time; the button reports
  `Sync pending` until the previous trip has synced.

Queue limits are `OFFLINE_EVENT_LIMIT` (default 1000) and
`OFFLINE_SMS_LIMIT` (default 200). At the limit, the firmware refuses the new
scan and shows a storage error rather than overwriting queued events.

---

## 7. Install and test in stages

1. **Backend**

   ```powershell
   cd backend
   .\.venv\Scripts\alembic.exe upgrade head
   .\.venv\Scripts\python.exe -m pytest
   ```

2. **Frontend**

   ```powershell
   cd frontend
   npm run test
   npm run build
   ```

3. **Simulator (no hardware)**

   ```powershell
   cd hardware\simulator
   python device_simulator.py --token smd_... --list-roster
   python device_simulator.py --token smd_... --start-trip --scan-uid A1B2C3D4 --scan-limit 2 --complete-trip
   ```

   The simulator uses the same authenticated endpoints as the firmware.

4. **Node-RED**

   - Import the flow and deploy.
   - `GET http://127.0.0.1:1880/schoolmove/status` should report Node-RED `ok`
     and the backend reachable.
   - Send a test emergency:

     ```powershell
     Invoke-RestMethod -Method Post -Uri http://127.0.0.1:1880/schoolmove/emergency `
       -Headers @{ "X-Emergency-Token" = "<value>" } `
       -ContentType "application/json" -Body '{"message":"Test drill"}'
     ```

5. **Hardware, one module at a time**

   - Power the ESP32 alone; confirm serial boot and LCD `Unit ready`.
   - Add the RC522; confirm `RC522 ready` and that an unknown card is rejected.
   - Add the LCD/LEDs/buzzer; confirm scan feedback and the button rules.
   - Add GPS; confirm `[gps] ...` fixes in the monitor and that scans still work
     with the antenna disconnected.
   - Add the SIM800L on its own supply; confirm `SIM800L ready` and one test SMS.
   - Add Wi-Fi/Node-RED; confirm `GET /schoolmove/api/devices/roster` syncs the
     card list, events upload and parent e-mail is sent.
   - Restart the ESP32 mid-trip and confirm the trip and onboard count resume.
   - Start a trip, unplug the router, scan a card, then restore the router and
     confirm the unit shows `T* sync`, binds the trip and uploads the queued
     scan without duplicates.

Physical hardware tests have **not** been run for this repository. The firmware
was compile-checked with `arduino-cli` against the ESP32 Arduino core 3.3.12 and
the libraries pinned in `hardware/esp32/platformio.ini`, but only a bench test
on the real unit can confirm the wiring, the SIM800L power supply and the GPS
antenna.

---

## 8. Troubleshooting

| Symptom | Check |
| --- | --- |
| `RC522 not detected` | 3.3 V supply, SPI pins, SS/RST, common ground; some clones need a card present at boot |
| `Unknown card` for a registered card | UID case/spacing (firmware normalises to uppercase hex); card status must be `enrolled`; roster may not have synced yet |
| `No active trip` | Start a scheduled trip for this bus in the admin app, then press the button |
| Button does nothing | GPIO34 needs an external pull-down; check `BUTTON_ACTIVE_HIGH` |
| `Device token rejected` | Rotate the token and update `config.h`; old tokens stop working immediately |
| Events stay queued | Node-RED must reach the backend; check `/schoolmove/status` and the Node-RED debug pane |
| Parent e-mail missing | Guardian has no e-mail on file, SMTP credentials are not set, or `node-red-node-email` is not installed |
| SMS never sends | SIM800L supply/ground, SIM PIN disabled, antenna fitted, `ENABLE_GSM_SMS` set to `1` |
| `WiFi --` and no events | ESP32 is 2.4 GHz only; use the LAN IP of Node-RED, not `127.0.0.1` |
| LCD blank | I2C address (`0x27` or `0x3F`), SDA/SCL pins, contrast potentiometer |
