#!/usr/bin/env python3
"""End-to-end device simulator for SchoolMove Intelligence.

This is a *simulator*: it prints a clear label and never claims to be hardware.
It uses exactly the same authenticated device API and backend business logic as
the ESP32 firmware, so it is useful for demos and for testing before the board
is wired.

Examples
--------
Provision with a provisioning key and run for two minutes:

    python device_simulator.py ^
      --device-id SIM-BUS-001 --bus-id 1 ^
      --provisioning-key "your-provisioning-key" ^
      --scan-template 1 --run-seconds 120

Provision with an administrator login:

    python device_simulator.py --device-id SIM-BUS-001 --bus-id 1 ^
      --admin-user admin --admin-password "..."

Reuse an existing device token:

    python device_simulator.py --token smd_... --device-id SIM-BUS-001

No third-party packages are required.
"""

from __future__ import annotations

import argparse
import json
import random
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any

SIMULATION_TAG = "[SIMULATOR]"

# A short morning loop around Musanze, Rwanda. The simulator interpolates
# between these points so the map shows movement rather than teleporting.
ROUTE = [
    (-1.49950, 29.63400),
    (-1.50060, 29.63590),
    (-1.50200, 29.63780),
    (-1.50320, 29.63900),
    (-1.50490, 29.64070),
    (-1.50630, 29.64240),
    (-1.50780, 29.64410),
    (-1.50900, 29.64550),
]


def log(message: str) -> None:
    print(f"{SIMULATION_TAG} {message}", flush=True)


def request(
    base_url: str,
    method: str,
    path: str,
    *,
    payload: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    timeout: float = 70.0,
) -> tuple[int, Any]:
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    request_headers = {"Accept": "application/json"}
    if body is not None:
        request_headers["Content-Type"] = "application/json"
    if headers:
        request_headers.update(headers)

    http_request = urllib.request.Request(
        f"{base_url.rstrip('/')}{path}",
        data=body,
        method=method,
        headers=request_headers,
    )
    try:
        with urllib.request.urlopen(http_request, timeout=timeout) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            parsed = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            parsed = raw.decode("utf-8", "replace")
        return exc.code, parsed
    except urllib.error.URLError as exc:
        return 0, f"connection failed: {exc.reason}"


def provision(args: argparse.Namespace) -> str:
    payload: dict[str, Any] = {
        "device_id": args.device_id,
        "firmware_version": "simulator-1.0.0",
    }
    if args.bus_id is not None:
        payload["bus_id"] = args.bus_id
    if args.name:
        payload["name"] = args.name

    if args.provisioning_key:
        headers = {"X-Provisioning-Key": args.provisioning_key}
    else:
        if not (args.admin_user and args.admin_password):
            raise SystemExit(
                "Registration needs --provisioning-key or --admin-user/--admin-password."
            )
        status, body = request(
            args.base_url,
            "POST",
            "/api/auth/login",
            payload={"username": args.admin_user, "password": args.admin_password},
        )
        if status != 200:
            raise SystemExit(f"Administrator login failed ({status}): {body}")
        headers = {"Authorization": f"Bearer {body['access_token']}"}

    status, body = request(
        args.base_url, "POST", "/api/devices/register", payload=payload, headers=headers
    )
    if status == 409:
        raise SystemExit(
            f"Device '{args.device_id}' already exists. Use --token with its existing "
            "token, or rotate the token in the admin API."
        )
    if status != 201:
        raise SystemExit(f"Device registration failed ({status}): {body}")

    log(f"registered {body['device_id']} (device row #{body['id']})")
    log("store this token; it is shown only once")
    return body["token"]


def gps_fix(index: int, total: int) -> tuple[float, float, float]:
    """Interpolate along ROUTE, with small jitter so the marker moves smoothly."""
    position = index % total
    start = ROUTE[position]
    end = ROUTE[(position + 1) % total]
    fraction = (index % 12) / 12.0
    latitude = start[0] + (end[0] - start[0]) * fraction
    longitude = start[1] + (end[1] - start[1]) * fraction
    latitude += random.uniform(-0.00002, 0.00002)
    longitude += random.uniform(-0.00002, 0.00002)
    accuracy = random.uniform(4.0, 9.0)
    return round(latitude, 7), round(longitude, 7), round(accuracy, 1)


def run(args: argparse.Namespace, token: str) -> None:
    headers = {"X-Device-Token": token}
    now = datetime.now(timezone.utc).astimezone()
    log(f"started at {now.strftime('%H:%M:%S')} against {args.base_url}")
    log("heartbeat, GPS and fingerprint traffic is simulated, not real hardware")
    if args.scan_template:
        log(f"fingerprint template '{args.scan_template}' will be sent every {args.scan_interval}s")
    else:
        log("no --scan-template supplied; only heartbeat and GPS will be sent")

    started = time.monotonic()
    next_heartbeat = 0.0
    next_gps = 0.0
    next_scan = args.scan_interval
    gps_index = 0
    scans_sent = 0
    failures = 0

    while True:
        elapsed = time.monotonic() - started
        if args.run_seconds and elapsed >= args.run_seconds:
            break

        if elapsed >= next_heartbeat:
            status, body = request(
                args.base_url,
                "POST",
                "/api/devices/heartbeat",
                payload={"firmware_version": "simulator-1.0.0"},
                headers=headers,
            )
            if status == 200:
                trip = body.get("active_trip")
                trip_text = f"trip #{trip['id']} ({trip['route_name']})" if trip else "no active trip"
                log(f"heartbeat ok · bus {body.get('bus_registration_number') or '—'} · {trip_text}")
            else:
                failures += 1
                log(f"heartbeat failed ({status}): {body}")
                if status == 401:
                    raise SystemExit("Token rejected. Rotate the token and update the simulator.")
            next_heartbeat = elapsed + args.heartbeat_interval

        if elapsed >= next_gps and not args.no_gps:
            latitude, longitude, accuracy = gps_fix(gps_index, len(ROUTE))
            gps_index += 1
            status, body = request(
                args.base_url,
                "POST",
                "/api/devices/gps",
                payload={
                    "latitude": latitude,
                    "longitude": longitude,
                    "accuracy": accuracy,
                },
                headers=headers,
            )
            if status == 201:
                trip_text = f"trip #{body['trip_id']}" if body.get("trip_id") else "no trip"
                log(f"GPS {latitude:.6f}, {longitude:.6f} ±{accuracy} m · {trip_text}")
            else:
                failures += 1
                log(f"GPS failed ({status}): {body}")
            next_gps = elapsed + args.gps_interval

        if (
            args.scan_template
            and elapsed >= next_scan
            and (args.scan_limit == 0 or scans_sent < args.scan_limit)
        ):
            scan_payload: dict[str, Any] = {"sensor_template_id": args.scan_template}
            if args.round_trip:
                scan_payload["event_type"] = "boarding" if scans_sent % 2 == 0 else "exiting"
            status, body = request(
                args.base_url,
                "POST",
                "/api/devices/fingerprint-event",
                payload=scan_payload,
                headers=headers,
            )
            if status == 201:
                scans_sent += 1
                log(
                    f"scan template '{args.scan_template}' -> {body['event_type']} "
                    f"for student #{body['student_id']} on trip #{body['trip_id']}"
                )
            elif status == 409:
                log(f"scan rejected by business rules (409): {body}")
                scans_sent += 1
            elif status == 404:
                log(f"scan template '{args.scan_template}' is not enrolled on this device")
                scans_sent += 1
            else:
                failures += 1
                log(f"scan failed ({status}): {body}")
            next_scan = elapsed + args.scan_interval

        time.sleep(0.2)

    log(f"finished · {gps_index} GPS fixes · {scans_sent} scans · {failures} failures")


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Simulated ESP32 device for SchoolMove Intelligence (no hardware)."
    )
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--token", help="Existing device token (skips registration)")
    parser.add_argument("--provisioning-key", help="Deployment provisioning key")
    parser.add_argument("--admin-user", help="Administrator username for registration")
    parser.add_argument("--admin-password", help="Administrator password for registration")
    parser.add_argument("--device-id", default="SIM-BUS-001")
    parser.add_argument("--name", default="Simulated bus unit")
    parser.add_argument("--bus-id", type=int, help="Bus to assign at registration")
    parser.add_argument("--gps-interval", type=float, default=5.0)
    parser.add_argument("--heartbeat-interval", type=float, default=10.0)
    parser.add_argument("--scan-template", help="Enrolled sensor template id to scan")
    parser.add_argument("--scan-interval", type=float, default=20.0)
    parser.add_argument(
        "--scan-limit", type=int, default=0, help="Stop after N scans (0 = unlimited)"
    )
    parser.add_argument("--no-gps", action="store_true", help="Send only heartbeats/scans")
    parser.add_argument(
        "--run-seconds", type=float, default=0, help="Stop after N seconds (0 = until Ctrl+C)"
    )
    parser.add_argument(
        "--round-trip",
        action="store_true",
        help="Send 'boarding' then 'exiting' explicitly instead of auto-detection",
    )
    args = parser.parse_args(argv)
    if min(args.gps_interval, args.heartbeat_interval, args.scan_interval) <= 0:
        parser.error("intervals must be greater than zero")
    if args.scan_limit < 0:
        parser.error("--scan-limit cannot be negative")
    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    log("SchoolMove Intelligence device simulator")
    token = args.token or provision(args)
    try:
        run(args, token)
    except KeyboardInterrupt:
        log("stopped by user")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
