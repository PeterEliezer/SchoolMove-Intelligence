# ESP32 firmware (RFID vehicle unit)

PlatformIO project for the vehicle unit. It reads RC522 RFID cards, keeps a
crash-safe local trip/onboard state, queues attendance events and sends them
through Node-RED to the FastAPI backend. A SIM800L sends parent SMS
independently. GPS is optional. There is no fingerprint sensor.

Full wiring, provisioning, payloads, Node-RED setup and the staged test plan are
in [`documentation/hardware/README.md`](../../documentation/hardware/README.md).

## Files

```text
include/
|-- config.example.h      # copy to config.h and fill in secrets/pins
|-- AppTypes.h            # shared structs/enums
|-- StorageManager.h      # LittleFS event/SMS queues, roster, rejected audit
|-- TripManager.h         # NVS trip + onboard state
|-- AttendanceManager.h   # card -> student, board/exit decision, event queue
|-- RfidManager.h         # RC522 polling, one event per placement
|-- GPSManager.h          # non-blocking TinyGPSPlus parser
|-- WiFiManager.h         # non-blocking Wi-Fi connect/backoff
|-- NodeRedManager.h      # HTTP gateway sync in a FreeRTOS task
|-- GSMSmsManager.h       # SIM800L SMS in a separate FreeRTOS task
|-- NotificationManager.h # builds guardian SMS messages
|-- LcdManager.h          # 16x2 I2C display
`-- AlertManager.h        # LEDs, buzzer patterns, alert text
src/                      # matching .cpp files and main.cpp
```

`include/config.h` and `.pio/` are git-ignored, so credentials never reach the
repository.

## Quick start

```powershell
cd hardware\esp32
Copy-Item include\config.example.h include\config.h
# edit include\config.h: WIFI_*, NODERED_BASE_URL, DEVICE_ID, DEVICE_TOKEN
pio run -t upload
pio run -t uploadfs
pio device monitor
```

Use the LAN IP of the Node-RED host, for example
`http://192.168.1.10:1880/schoolmove`, not `127.0.0.1`. The ESP32 is 2.4 GHz only.

Libraries pinned in `platformio.ini`: ArduinoJson, MFRC522, TinyGPSPlus and
LiquidCrystal_I2C. The old Adafruit Fingerprint/AS608 dependency is gone.

## Task layout

| Core | Task | Responsibility |
| --- | --- | --- |
| 1 | Arduino `loop()` | RFID polling, button debounce, GPS parsing, LCD, LEDs, buzzer |
| 0 | `net` | Wi-Fi state machine, Node-RED HTTP (heartbeat, roster, events, trip start/complete) |
| 0 | `gsm` | SIM800L initialisation and SMS retries |

HTTPClient and SMS AT commands block only their own task. RFID scanning keeps
running while the network or modem is slow or offline.

## Behaviour

- **RFID.** One card placement produces at most one event. A card must leave the
  reader before it can be read again.
- **Unknown cards.** Any UID missing from the cached roster is rejected locally
  with a red LED, buzzer and `Unknown <last4>`. It is never auto-registered and
  never sent to the backend; the UID is copied to `/rejected.ndjson` so an
  administrator can authorise it on the dashboard first.
- **No active trip.** Scans are rejected until the button starts a trip.
- **Direction.** First scan boards, second scan exits. There is no mode switch.
- **Button.** Starts the next scheduled trip when idle; completes the trip only
  when the local onboard count is zero. Otherwise it shows `N still onboard`.
- **Offline start.** With the router or Node-RED unreachable, the button starts
  the trip locally with a provisional id so scanning never stops. On reconnect
  the unit adopts the backend trip id and re-keys its queued events.
- **Offline completion.** The unit marks the trip `CLOSING`, uploads the
  remaining scans and confirms the completion when the link returns. The button
  reports `Sync pending` until then, and a new trip cannot start before the
  previous one has synced.
- **Restart.** Trip state, onboard student keys, bound/provisional id and any
  pending sync are stored in NVS. The trip is resumed, never auto-ended.
- **Queue.** Every event is written to `/events.ndjson` before sending, with a
  unique `event_id`. 2xx responses remove it; 4xx responses are copied to
  `/rejected.ndjson`; network/5xx errors retry with backoff.
- **GPS.** Optional. `gps_valid=false` and no coordinates when there is no recent
  fix; otherwise a position is posted every `GPS_SEND_INTERVAL_MS`.
- **SMS.** Parent SMS goes to the SIM800L queue and is retried until `+CMGS`.
  Wi-Fi and GSM never share a connection.
- **Heartbeat.** Interval is adopted from the backend response (default 30 s,
  clamped to 5-600 s).
- **TLS.** `ALLOW_INSECURE_TLS` defaults to 1 for local pilots. Install a CA
  certificate and disable it before handling real child data over HTTPS.

## Serial output

```text
[storage] ready: 0 event(s), 0 SMS pending
[trip] resumed trip #12 (Morning Loop); never auto-ended; 14 student(s) onboard
[rfid] RC522 ready (version 0x92)
[attendance] Aline Uwimana boarding (A1B2C3D4); onboard=1; event=ESP32-BUS-001-...
[net] roster synchronised
[net] event accepted (boarding); backend onboard=1
[gsm] SMS sent
```

## Provisioning

Register the device first and paste the one-time `smd_...` token into
`DEVICE_TOKEN`. Full steps and API contracts are in
[`documentation/hardware/README.md`](../../documentation/hardware/README.md).
