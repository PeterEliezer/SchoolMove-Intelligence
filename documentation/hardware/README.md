# Hardware integration - status and plan

## Current status

**No hardware is connected.** The health endpoint reports `hardware_connected: false`. No authenticated device endpoints exist yet. The software platform - authentication, people, fleet, trips, boarding, GPS display, notifications, safety and reports - is implemented; hardware integration is the remaining work.

Fingerprint **enrolment metadata** can be recorded manually through `/api/fingerprint-enrollments` and the admin **Fingerprint** screen. This stores only a matched sensor template ID, device ID, status and timestamps - never an image or raw template. Boarding/exiting events can be verified against that metadata, but the AS608 match itself is still performed outside this platform.

GPS **positions** can be recorded through `POST /api/gps-positions` and viewed on the admin **Fleet map** and guardian **Bus map**. Every row has an explicit source. Because no GPS module or device ingestion exists, current map data is entered manually or marked `simulation`; the UI shows **SIMULATION MODE** and **GPS hardware: Not connected**. Authenticated `POST /api/devices/gps` ingestion and a live sensor/scan flow are not implemented.

## Intended hardware

- ESP32 (Wi-Fi initially; GSM/SIM800L optional later)
- AS608 fingerprint sensor (matching performed inside the sensor)
- GPS module (e.g. NEO-6M)
- Stable power supply

## Integration rules

1. The ESP32 talks to the backend over a documented, **authenticated** REST API. Device credentials are never exposed to the frontend.
2. The backend receives only a **matched sensor template ID**, never raw fingerprint images. Raw biometric images are never stored.
3. Every hardware event goes through the **same backend business logic** as simulator events - no separate fake logic.
4. GPS positions require timestamps and a source (`device`, `simulation`, `manual`). Simulated data must be visibly labelled as SIMULATION MODE.
5. If GPS or a device is unavailable, the system reports that honestly rather than pretending data is live.

## Planned device endpoints

- `POST /api/devices/register`
- `POST /api/devices/heartbeat`
- `POST /api/devices/fingerprint-event`
- `POST /api/devices/gps` - must reuse the existing GPS validation and `gps_positions` storage, with `source=device`
- `GET /api/devices/status`

Firmware skeletons will be added under `hardware/esp32/`, `hardware/fingerprint/`, `hardware/gps/` and `hardware/simulator/` when hardware integration begins. Device registration and credentials are not implemented; until then, GPS data from the API is manual or simulated and is labelled accordingly.
