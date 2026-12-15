# RFID device simulator

`device_simulator.py` drives the real authenticated device API without any
hardware. It registers or reuses a device, heartbeats, sends interpolated GPS
movement, lists the RFID roster and optionally starts a trip, scans one or more
card UIDs and completes the trip. Every line is prefixed `[SIMULATOR]`.

It shares the backend paths with the ESP32 firmware, so trip/assignment rules,
idempotent `event_id` retries, automatic boarding/exiting and source labelling
behave exactly as they will on the board. GPS rows arrive as `source=device`;
they are still simulated movement and must not be presented as live tracking.

Python standard library only - no packages to install.

```powershell
cd hardware\simulator

# See which cards are registered for the device bus
python device_simulator.py --token smd_... --list-roster

# Provision, start the next scheduled trip, scan twice and complete
python device_simulator.py --device-id SIM-BUS-001 --bus-id 1 `
  --provisioning-key "YOUR_PROVISIONING_KEY" `
  --start-trip --scan-uid A1B2C3D4 --scan-limit 2 --complete-trip

# Reuse a token, run for two minutes without GPS, explicit boarding/exiting
python device_simulator.py --device-id SIM-BUS-001 --token smd_... `
  --no-gps --round-trip --scan-uid A1B2C3D4 --run-seconds 120
```

Useful flags: `--scan-uid`, `--list-roster`, `--start-trip`, `--complete-trip`,
`--gps-interval`, `--heartbeat-interval`, `--scan-interval`, `--scan-limit`,
`--round-trip` (send explicit boarding/exiting), `--no-gps`, `--run-seconds`.
`--help` lists everything.

If `--scan-uid` is omitted, the simulator fetches the roster and uses the first
card. If the roster is empty it only sends heartbeat and GPS traffic.

Full API contracts and provisioning steps are in
[`documentation/hardware/README.md`](../../documentation/hardware/README.md).
