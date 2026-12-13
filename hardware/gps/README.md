# GPS module

A NEO-6M or NEO-8M module provides latitude/longitude to the ESP32 over UART
(9600 baud). The firmware reads NMEA with TinyGPSPlus and posts fixes to
`POST /api/devices/gps`; the backend stores them with `source=device` and the
bus taken from the device token.

- Wire GPS TX to GPIO4 and GPS RX (optional) to GPIO5 by default.
- The first fix can take 1-2 minutes outdoors. Fixes older than 5 s are skipped.
- Up to 20 fixes are buffered offline and flushed when a send succeeds.
- If there is no fix, no position is invented. The map keeps the last known
  position with its timestamp, or reports that none is available.

See [`documentation/hardware/README.md`](../../documentation/hardware/README.md)
for full wiring and troubleshooting.
