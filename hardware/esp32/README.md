# ESP32 firmware

PlatformIO project for the vehicle unit. It keeps Wi-Fi alive, heartbeats every
~30 s, streams GPS fixes and forwards AS608 fingerprint matches.

## Files

- `platformio.ini` - board, pinned libraries (ArduinoJson, Adafruit Fingerprint,
  TinyGPSPlus)
- `include/config.example.h` - copy to `include/config.h` and fill in
- `src/main.cpp` - firmware

`include/config.h` and `.pio/` are git-ignored, so Wi-Fi and device credentials
never reach the repository.

## Quick start

```powershell
cd hardware\esp32
Copy-Item include\config.example.h include\config.h
# edit include\config.h: WIFI_SSID, WIFI_PASSWORD, API_BASE_URL, DEVICE_ID, DEVICE_TOKEN
pio run -t upload
pio device monitor
```

Use the PC's LAN IP for `API_BASE_URL` when running locally
(`http://192.168.1.10:8000`), because the board cannot reach `127.0.0.1`. The
ESP32 is 2.4 GHz only.

## Default pin map

| Function | ESP32 pin | Config macro |
| --- | --- | --- |
| AS608 TX -> ESP32 RX | GPIO16 | `FP_RX_PIN` |
| AS608 RX <- ESP32 TX | GPIO17 | `FP_TX_PIN` |
| GPS TX -> ESP32 RX | GPIO4 | `GPS_RX_PIN` |
| GPS RX <- ESP32 TX | GPIO5 | `GPS_TX_PIN` |
| Status LED | GPIO2 | `STATUS_LED_PIN` |

All modules are 3.3 V logic and share ground. Change the macros if your board
uses different pins.

## Behaviour

- Connects to Wi-Fi and retries forever. Heartbeat interval is adopted from the
  backend response (default 30 s, clamped to 5-600 s).
- Sends a GPS fix every 10 s when the fix is valid and younger than 5 s. Up to
  20 fixes are buffered while offline and flushed after a successful send.
- Polls the AS608 for a finger. One event is sent per placement, with a 4 s
  cooldown; only the matched `sensor_template_id` is transmitted.
- The status LED blinks once per successful heartbeat and twice per recorded
  fingerprint event.
- `setInsecure()` is used for HTTPS in the pilot. Replace it with a CA
  certificate before real child data is handled.

## Serial output

```text
[wifi] connected, ip=192.168.1.42
[fp] AS608 ready
[heartbeat] ok; active trip #12
[gps] -1.499500, 29.634000 (±6.5 m, 9 sats)
[fp] template 7 -> boarding for student #3
```

## Provisioning

Register the device first and paste the one-time token into `DEVICE_TOKEN`. Full
steps, API contracts and troubleshooting are in
[`documentation/hardware/README.md`](../../documentation/hardware/README.md).
