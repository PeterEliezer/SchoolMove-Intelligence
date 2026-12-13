# Device simulator

`device_simulator.py` drives the real authenticated device API without any
hardware. It registers or reuses a device, heartbeats, sends interpolated GPS
movement and optionally scans an enrolled template. Every line is prefixed
`[SIMULATOR]`.

It shares the backend path with the ESP32 firmware, so trip/assignment rules,
`auto` boarding/exiting and source labelling behave exactly as they will on the
board. GPS rows arrive as `source=device`; they are still simulated movement and
must not be presented as live tracking.

Python standard library only - no packages to install.

```powershell
cd hardware\simulator

# Provision with the deployment key and run for two minutes
python device_simulator.py --device-id SIM-BUS-001 --bus-id 1 `
  --provisioning-key "YOUR_PROVISIONING_KEY" --scan-template 1 --run-seconds 120

# Reuse an existing token
python device_simulator.py --device-id SIM-BUS-001 --token smd_... --no-gps
```

Useful flags: `--gps-interval`, `--heartbeat-interval`, `--scan-interval`,
`--scan-limit`, `--round-trip` (send explicit boarding/exiting), `--no-gps`,
`--run-seconds`. `--help` lists everything.

Full API contracts and provisioning steps are in
[`documentation/hardware/README.md`](../../documentation/hardware/README.md).
