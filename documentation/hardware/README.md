# Hardware integration

The vehicle unit is an **ESP32** with an **AS608** fingerprint sensor and a serial
**GPS** module. It reports heartbeats, GPS fixes and fingerprint matches to the
same FastAPI backend the web app uses. The backend applies the *same* trip,
assignment and reconciliation rules as manual entry; there is no separate
"hardware mode" and no raw biometric data leaves the sensor.

> **Status:** the authenticated device API, firmware and simulator are
> implemented and tested. A physical board still has to be wired, provisioned
> and flashed. Until a device sends a heartbeat, `GET /api/health` reports
> `hardware_connected: false` and the UI labels GPS data as manual or simulated.

## How it fits together

```text
AS608 sensor --UART--> ESP32 --Wi-Fi/HTTPS--> FastAPI --SQLAlchemy--> database
GPS module   --UART-->   |                        |
                         +-- X-Device-Token ------+--> gps_positions (source=device)
                                                   +--> boarding_events (fingerprint)
                                                   +--> device.last_seen_at (heartbeat)
```

1. An administrator registers the device once and assigns it to a bus. The
   response contains a one-time `smd_...` token.
2. The firmware stores the token in `include/config.h` and sends it as
   `X-Device-Token` on every request. The backend stores only its SHA-256 hash.
3. Heartbeats update `last_seen_at`. A device counts as online while its last
   heartbeat is newer than `DEVICE_HEARTBEAT_TIMEOUT_SECONDS` (default 180 s).
4. GPS fixes are written with `source=device`; the bus is derived from the
   token, so a device cannot report for another bus.
5. A fingerprint match sends only the matched `sensor_template_id`. The backend
   resolves the enrolment, finds the active trip for the device's bus and calls
   the shared boarding service. With `event_type=auto`, the first scan boards and
   the second scan exits.

## Provisioning

A device is registered with either an administrator JWT or the deployment
provisioning key.

### Option A - administrator login

```powershell
$login = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/login `
  -ContentType 'application/json' `
  -Body '{"username":"admin","password":"YOUR_PASSWORD"}'

Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/devices/register `
  -Headers @{ Authorization = "Bearer $($login.access_token)" } `
  -ContentType 'application/json' `
  -Body '{"device_id":"ESP32-BUS-001","name":"Bus 1 vehicle unit","bus_id":1}'
```

### Option B - provisioning key

Set `DEVICE_PROVISIONING_KEY` to a long random value on the backend, then:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/devices/register `
  -Headers @{ 'X-Provisioning-Key' = 'YOUR_PROVISIONING_KEY' } `
  -ContentType 'application/json' `
  -Body '{"device_id":"ESP32-BUS-001","bus_id":1}'
```

The response is the only time the token is shown:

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

Copy `token` into the firmware `DEVICE_TOKEN`. Losing it means rotating it with
`POST /api/devices/{device_id}/token` (administrator only); the old token stops
working immediately. One device may be assigned to each bus.

## Device API

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/devices/register` | admin JWT or `X-Provisioning-Key` | Provision a device; returns the token once |
| `GET` | `/api/devices` | admin JWT | List devices with online state (never the token) |
| `PATCH` | `/api/devices/{device_id}` | admin JWT | Rename, reassign to a bus, activate/deactivate |
| `POST` | `/api/devices/{device_id}/token` | admin JWT | Rotate the token |
| `POST` | `/api/devices/heartbeat` | `X-Device-Token` | Liveness ping; returns bus and active trip |
| `GET` | `/api/devices/status` | `X-Device-Token` | Self-check: assignment, active trip, last heartbeat |
| `POST` | `/api/devices/gps` | `X-Device-Token` | Record a position as `source=device` |
| `POST` | `/api/devices/fingerprint-event` | `X-Device-Token` | Record a sensor match through shared boarding logic |

Example heartbeat response:

```json
{
  "device_id": "ESP32-BUS-001",
  "server_time": "2026-01-01T07:30:00Z",
  "bus_id": 1,
  "bus_registration_number": "RAB 123 A",
  "active_trip": { "id": 12, "route_name": "Morning - Musanze", "bus_id": 1, "status": "in_progress" },
  "heartbeat_interval_seconds": 30
}
```

GPS request body (no `source` field; it is always `device`):

```json
{ "latitude": -1.4995, "longitude": 29.634, "accuracy": 6.5 }
```

Fingerprint request body (no image, no student id, no bus id):

```json
{ "sensor_template_id": "7", "event_type": "auto" }
```

Errors the firmware handles:

- `401` - missing, inactive or rotated token. Re-provision or rotate.
- `404` - the template is not an active enrolment for this device.
- `409` - no active trip for the bus, no bus assigned, or a duplicate/rejected
  event from the shared business rules.
- `422` - invalid coordinates, a `trip_id` from another bus, or a timestamp
  more than five minutes in the future.

## Wiring

Defaults from `hardware/esp32/include/config.example.h`. They match a standard
ESP32 DevKit v1 (WROOM-32); change them in `config.h` if your board differs.

### AS608 fingerprint sensor

| AS608 | ESP32 | Note |
| --- | --- | --- |
| VCC (red) | 3V3 | The AS608 is 3.3 V logic; do not feed 5 V data |
| GND (black) | GND | Common ground |
| TX (yellow) | GPIO16 | UART1 RX (`FP_RX_PIN`) |
| RX (white) | GPIO17 | UART1 TX (`FP_TX_PIN`) |

Baud 57600. Enrol template IDs with the sensor (or a vendor tool) and record the
same ID through the admin **Fingerprint** screen with `sensor_device_id` set to
this device's `device_id` (or left empty to allow any device). A template that is
not enrolled for this device is rejected with `404`.

### GPS module (NEO-6M / NEO-8M)

| GPS | ESP32 | Note |
| --- | --- | --- |
| VCC | 3V3 or 5V | Per breakout; check its regulator |
| GND | GND | Common ground |
| TX | GPIO4 | UART2 RX (`GPS_RX_PIN`) |
| RX | GPIO5 | UART2 TX (`GPS_TX_PIN`, optional) |

Baud 9600. The first fix can take 1-2 minutes outdoors with a clear sky view.
The firmware buffers up to 20 unsent fixes while offline and flushes them when a
send succeeds.

### Power

Use a stable supply (USB or a 5 V buck from the vehicle). Fingerprint reads draw
a current spike; a weak supply shows up as `AS608 did not accept the password`
or random sensor resets.

## Flash the firmware

1. Install [PlatformIO](https://platformio.org/) (VS Code extension or CLI).
2. `cd hardware/esp32`
3. `Copy-Item include\config.example.h include\config.h` and fill in Wi-Fi,
   `API_BASE_URL`, `DEVICE_ID` and `DEVICE_TOKEN`. For a local backend use the
   PC's LAN IP (for example `http://192.168.1.10:8000`), not `127.0.0.1`; the
   ESP32 must be on the same 2.4 GHz network.
4. `pio run -t upload`
5. `pio device monitor` and watch for `[wifi] connected`, `[fp] AS608 ready`,
   heartbeat responses and `[gps]` fixes.

See [`hardware/esp32/README.md`](../../hardware/esp32/README.md) for pin and
behaviour notes.

## Simulator (no hardware)

`hardware/simulator/device_simulator.py` uses the same authenticated endpoints
and prints `[SIMULATOR]` on every line. It needs only the Python standard
library.

```powershell
cd hardware\simulator
python device_simulator.py --device-id SIM-BUS-001 --bus-id 1 `
  --provisioning-key "YOUR_PROVISIONING_KEY" --scan-template 1 --run-seconds 120
```

Add `--round-trip` to send explicit `boarding`/`exiting` instead of `auto`, or
`--token smd_...` to reuse an existing device. Data created by the simulator is
honest: GPS rows are `source=device` because they arrive through the device API,
but they are simulated vehicle movement. Use it for demos and pre-wiring tests,
not as evidence of live tracking.

## Verifying a connection

1. `GET /api/health` returns `"hardware_connected": true` and
   `"devices_online": 1` within three minutes of the first heartbeat.
2. The admin **Fleet map** card reads **DEVICE GPS ACTIVE** and shows the count.
3. A device GPS row appears with source `device`; manual and simulated rows keep
   their own labels.
4. Scan an enrolled finger during an active trip. The response names the student
   and `boarding` or `exiting`, and the passenger manifest updates.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `hardware_connected` stays false | Is the backend reachable from the ESP32 (LAN IP, not localhost)? Is the token current? |
| `401` on every request | Token rotated, device deactivated, or `DEVICE_TOKEN` has a typo |
| `409` on GPS | Device has no `bus_id`; assign it with `PATCH /api/devices/{device_id}` |
| `409` on scan | No active trip, or a duplicate scan the shared rules rejected |
| `404` on scan | Template not enrolled, or enrolled to a different `sensor_device_id` |
| AS608 not detected | TX/RX swapped, wrong baud, or 5 V logic; verify 3.3 V and common ground |
| No GPS fix | Antenna outdoors, sky view, TX from GPS to GPIO4, 9600 baud |
| Render free backend sleeps | The first request can take up to a minute; the firmware timeout is 25 s and retries on the next loop |

## Privacy and safety

- Only the matched template ID crosses the network. Images and raw templates
  stay in the sensor; the database stores enrolment metadata only.
- Device tokens are stored hashed and are never returned by list endpoints.
- HTTPS is used when `API_BASE_URL` starts with `https://`; the pilot firmware
  uses `setInsecure()`. Install a CA certificate before handling real child data.
- Do not enrol real children until consent, retention and access policies are
  approved. Use consenting volunteers during the hardware trial.
