# Node-RED gateway and automation

`flows.json` is the HTTP gateway between the ESP32 and FastAPI, plus the
automation layer for parent e-mail, Telegram administrator alerts, connectivity
status and emergency messages.

## Install

```powershell
npm install -g --unsafe-perm node-red
npm install -g node-red-node-email
node-red
```

Import `flows.json` at `http://127.0.0.1:1880`, set the environment variables
below, configure the **Parent email** node once (see "Parent e-mail"), then
deploy.

## Environment

Copy `.env.example` to `.env` for reference, but Node-RED reads process
environment variables. On PowerShell:

```powershell
$env:BACKEND_BASE_URL = "http://127.0.0.1:8000"
$env:TELEGRAM_BOT_TOKEN = "<bot token>"
$env:TELEGRAM_ADMIN_CHAT_ID = "<chat id>"
$env:EMERGENCY_WEBHOOK_TOKEN = "<long random value>"
node-red
```

`hardware/nodered/.env` and `flows_cred.json` are git-ignored. Never put
passwords, bot tokens or API secrets into `flows.json`. If `SMTP_HOST` is unset
the flow skips parent e-mail entirely; its only role is to enable that branch.

## Parent e-mail

Node-RED only expands environment variables inside function nodes. The
`node-red-node-email` node reads its SMTP settings directly from its own
configuration at startup, so open **Parent email** in the editor and fill in:

| Field | Value |
| --- | --- |
| Server | your SMTP host, e.g. `smtp.gmail.com` |
| Port | `587` (STARTTLS) or `465` with **Use secure connection** ticked |
| User / Password | the SMTP account; the password is encrypted in `flows_cred.json` |
| From | the sender address, e.g. `schoolmove@example.com` |
| To | **leave empty** — the flow addresses each guardian's own e-mail |

In this node the *To* field is also the node's label, which is why it is empty
in the flow. If you type a name there, every message is sent to that value
instead of the guardian. Until the node is configured, scans still succeed and
Node-RED logs `ENOTFOUND` for the mail step only.

## Routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/schoolmove/api/devices/*` | Transparent proxy to `${BACKEND_BASE_URL}/api/devices/*` |
| `GET` | `/schoolmove/api/devices/*` | Transparent proxy for reads such as `/api/devices/roster` |
| `POST` | `/schoolmove/emergency` | Telegram alert; requires `X-Emergency-Token` |
| `GET` | `/schoolmove/status` | Node-RED/backend connectivity and last device activity |

The ESP32 uses `NODERED_BASE_URL=http://<host>:1880/schoolmove`, so its
`/api/devices/heartbeat`, `/api/devices/roster`, `/api/devices/rfid-event` and
trip calls are proxied unchanged.

## Automation

On a successful `rfid-event`, the flow reads the contact fields returned by the
backend and:

- e-mails the guardian when `guardian_email` is present;
- sends a Telegram admin alert with the student, direction, trip and onboard
  count.

Trip start/complete produce Telegram messages. The emergency webhook sends a
Telegram alert and records the last emergency in flow context.

If Telegram or SMTP is not configured, the device event still succeeds; the
notification branch skips the missing channel.

## Why HTTP rather than MQTT

The traffic is low-volume request/response, already authenticated by a device
token, with HTTP status codes and idempotent retries. HTTP via Node-RED avoids a
broker and a second auth model. MQTT would only become worthwhile for large
fleets that need broker fan-out or very low-bandwidth telemetry.
