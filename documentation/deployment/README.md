# Deployment without a credit card (Render + Neon + Vercel)

This is the free, no-billing-information path. It puts the web app online with
HTTPS so it can be opened from a real phone on any network. There is no native
mobile app: the phone loads the same responsive web frontend (Vercel) and calls
the FastAPI backend (Render), which stores data in a free PostgreSQL project
(Neon).

```
Phone / desktop browser
        |
        v
Vercel  (static React build, HTTPS, no card)
        |  REST/JSON  (VITE_API_BASE_URL)
        v
Render  (FastAPI container, free plan, no card, sleeps when idle)
        |  SQLAlchemy
        v
Neon    (free PostgreSQL, no card, persists data)
```

Why this combination:

- **Render** free web services need no credit card. They spin down after 15
  minutes idle and have an **ephemeral filesystem**, so SQLite cannot be used for
  persistent data there.
- **Neon** free PostgreSQL needs no credit card and keeps the data. This project
  was validated against a real PostgreSQL server (migrations + admin/parent
  flows), so the hosted database path is tested.
- **Vercel** Hobby needs no credit card for the static frontend.

The repository already contains everything needed:

| File | Purpose |
| --- | --- |
| `Dockerfile` | Backend image: runs Alembic, optional seeding, then Uvicorn |
| `.dockerignore` | Keeps the build context small and secrets out |
| `render.yaml` | Render blueprint for the free backend (no disk) |
| `frontend/vercel.json` | Vercel build + single-page-app rewrite |
| `railway.json` | Optional Railway setup if you later add billing |

---

## 0. Prerequisites

- The repository pushed to GitHub (`origin` already points at
  `https://github.com/PeterEliezer/SchoolMove-Intelligence.git`).
- Free accounts on [Neon](https://neon.tech), [Render](https://render.com) and
  [Vercel](https://vercel.com). None of these requires a card for the tiers used
  here.

---

## 1. Create the free database (Neon)

1. Sign up at Neon (GitHub/Google login works, no card).
2. **Create project**. Choose a region close to you and the default PostgreSQL
   version.
3. Open **Connect** and copy the **direct** connection string (not the pooled
   one). It looks like:

   ```text
   postgresql://neondb_owner:password@ep-cool-name-123456.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```

4. If the string contains `channel_binding=require`, remove that parameter. It
   is not needed here and can trip older PostgreSQL drivers.

Keep this string private; it is the database password.

---

## 2. Deploy the backend (Render)

### Option A: Blueprint (uses `render.yaml`)

1. Render -> **New -> Blueprint** -> connect the GitHub repo.
2. Render reads `render.yaml` and asks for the variables marked `sync: false`:
   - `DATABASE_URL` -> paste the Neon connection string from step 1.
   - `CORS_ORIGINS` -> leave a placeholder like `https://example.vercel.app` for
     now; you will set the real Vercel URL in step 4.
3. Apply. `SECRET_KEY` is generated automatically, `SEED_ON_START=1` is set, and
   the health check is `/api/health`.

### Option B: Manual web service

1. Render -> **New -> Web Service** -> connect the repo.
2. Runtime **Docker**, Dockerfile path `./Dockerfile`, plan **Free**.
3. Health check path `/api/health`.
4. Add environment variables:

   | Variable | Value |
   | --- | --- |
   | `ENVIRONMENT` | `production` |
   | `SECRET_KEY` | long random string (generate below) |
   | `DATABASE_URL` | the Neon connection string |
   | `CORS_ORIGINS` | `https://<your-app>.vercel.app` (set after step 3) |
   | `CORS_ORIGIN_REGEX` | `^https://.*\.vercel\.app$` (optional, for previews) |
   | `DEVICE_PROVISIONING_KEY` | long random string, only if devices self-register |
   | `SEED_ON_START` | `1` for the first deploy |

   Generate a secret key locally:

   ```powershell
   .\backend\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

5. Deploy and note the service URL, for example
   `https://schoolmove-api.onrender.com`.
6. Open `https://<render-service>/api/health`. It should return
   `"status":"ok"`, `"version":"1.0.0"` and
   `"database":{"backend":"postgresql",...}`.

### Create the first accounts

Render's free plan has no shell or one-off jobs, so the image seeds itself when
`SEED_ON_START=1`. On the first boot, open **Logs** and look for lines like:

```text
created admin    (admin       ) password: ...
created driver   (driver      ) password: ...
created parent   (guardian    ) password: ...
```

Copy those one-time passwords now. The scripts are idempotent: later restarts
skip existing users, and because Neon keeps the data, the accounts survive
redeploys.

After the first successful boot you can set `SEED_ON_START=0` to skip the seed
step on future deploys.

---

## 3. Deploy the frontend (Vercel)

1. Vercel -> **Add New -> Project** -> import the same GitHub repo.
2. Set **Root Directory** to `frontend`. Vercel detects Vite and reads
   `frontend/vercel.json` (build `npm run build`, output `dist`, SPA rewrite).
3. Add an **Environment Variable**:

   | Name | Value |
   | --- | --- |
   | `VITE_API_BASE_URL` | the Render URL from step 2, e.g. `https://schoolmove-api.onrender.com` |

   This is read **at build time**, so set it before the first deploy (or
   redeploy after changing it).
4. Deploy and note the URL, for example `https://schoolmove.vercel.app`.

---

## 4. Connect the two and test on a phone

1. Return to Render and set `CORS_ORIGINS` to the exact Vercel URL, with no
   trailing slash: `https://schoolmove.vercel.app`. Redeploy or restart the
   backend so the value is picked up.
2. Open the Vercel URL on the phone.
3. Sign in with an account created in step 2.
4. Check the driver/parent bottom navigation and the fleet map.
5. Optionally use the browser's "Add to Home Screen" for an app-like shortcut
   (there is no full PWA manifest yet).

If you see a CORS error, the backend `CORS_ORIGINS` does not exactly match the
browser origin. If you see "Cannot reach the backend", check
`VITE_API_BASE_URL` and open `/api/health` directly.

---

## Free-tier behaviour to expect

| Service | Free limits | Effect |
| --- | --- | --- |
| Render web | Sleeps after 15 min idle, ~60 s to wake, 750 instance hours/month | First request after a quiet period is slow; the client timeout is 60 s |
| Neon Postgres | Scales to zero after 5 min idle, 0.5 GB storage | First query after idle wakes in about a second; data persists |
| Vercel | Hobby bandwidth/build limits | Fine for a pilot; no card |

### Optional: keep Render awake

To avoid the ~60 s cold start during a demo, use a free uptime monitor (for
example [cron-job.org](https://cron-job.org) or UptimeRobot) to request
`https://<render-service>/api/health` every 10 minutes. One always-on service
uses about 744 of the 750 free instance hours per month. Render can still
restart a free service at any time; Neon data is unaffected.

---

## Alternative: Railway (requires billing details)

Railway is convenient if you are willing to add a card. It supports persistent
volumes, so SQLite can be used instead of Postgres:

- Use `railway.json` and the root `Dockerfile`.
- Add a volume mounted at `/data`.
- Set `DATABASE_URL=sqlite:////data/schoolmove.db` (four slashes).
- Set `ENVIRONMENT=production`, `SECRET_KEY`, `CORS_ORIGINS`, and optionally
  `SEED_ON_START=1`.
- Generate a domain and check `/api/health`.

Because Railway has SSH/shell access, you can also run
`python scripts/seed_dev_users.py` manually instead of `SEED_ON_START`.

---

## Security checklist before sharing the link

- [ ] `SECRET_KEY` is a long random value, not the development default.
- [ ] `ENVIRONMENT=production`.
- [ ] `CORS_ORIGINS` lists only your real frontend origin(s).
- [ ] `SEED_ON_START` is turned off after the first deploy.
- [ ] Sample/real children's data is not loaded for a public demo.
- [ ] `DATABASE_URL` uses `sslmode=require` (Neon provides this).
- [ ] `DEVICE_PROVISIONING_KEY` is long and random, or left empty and devices
      are registered by an administrator instead.
- [ ] Only one backend instance runs (free plan is single-instance).
- [ ] You have a way to back up Neon data before destructive changes.
- [ ] Access tokens are stored in browser `localStorage`; treat this as a pilot
      setup and add refresh/revocation and stronger session handling before
      handling real data.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `database.backend` is `sqlite` on Render | `DATABASE_URL` missing/wrong | Paste the Neon URL; Render's local disk is wiped on idle |
| Database connection error with `channel_binding` | Neon URL parameter | Remove `channel_binding=require` from the URL |
| Frontend says "Cannot reach the backend" | Wrong `VITE_API_BASE_URL` or backend asleep | Open `/api/health`; the first request may take ~60 s |
| CORS error in the browser | `CORS_ORIGINS` does not match exactly | Add the exact `https://...` origin, no trailing slash, redeploy |
| 404 when refreshing a deep link | SPA rewrite missing | Confirm `frontend/vercel.json` and Root Directory `frontend` |
| Seeded passwords not found | Logs rolled over | Create a new admin directly in Neon, or redeploy with `SEED_ON_START=1` on an empty database |
| Deployment fails during build | Health check timeout on first boot | Increase the Render health-check grace period; the first boot runs migrations + seed |

---

## Connecting hardware to the hosted backend

The device API works the same locally and on Render. Registering a unit does not
require a redeploy:

1. Set `DEVICE_PROVISIONING_KEY` on Render to a long random value (or register
   with an administrator login instead), and restart the service.
2. Register the device with `POST /api/devices/register` and assign its bus.
3. Run the Node-RED gateway on a small always-on host (a school PC, Raspberry Pi
   or Node-RED hosting provider). Set `BACKEND_BASE_URL` to the
   `https://...onrender.com` URL and add the Telegram/SMTP settings. The ESP32 is
   not given the backend URL; `NODERED_BASE_URL` points at Node-RED, for example
   `http://192.168.1.10:1880/schoolmove`.
4. Put the returned `smd_...` token, `DEVICE_ID` and `NODERED_BASE_URL` into the
   firmware `include/config.h`, then flash the board.
5. Confirm `GET /api/health` reports `hardware_connected: true` and
   `devices_online: 1` after the first heartbeat, within
   `DEVICE_HEARTBEAT_TIMEOUT_SECONDS` (default 180 s), and that
   `GET http://<node-red>:1880/schoolmove/status` reports the backend reachable.

The Render free instance sleeps when idle. The firmware allows 25 s per request
and retries; a cold start can take close to a minute, so the first heartbeat
after a sleep may fail and succeed on the next one. RFID scanning, local trip
safety and trip/onboard state stay on the ESP32 while the backend wakes; scans
queue in LittleFS and sync later. Parent SMS is independent of the Wi-Fi path and
uses the SIM800L queue.

HTTPS is used automatically when a firmware URL starts with `https://`. The
pilot firmware calls `setInsecure()`; install a CA certificate before real
child data is handled.

Full wiring, API contracts and troubleshooting are in
[`documentation/hardware/README.md`](../hardware/README.md).

## What is still simulated

Device ingestion is implemented, but a deployment only shows live telemetry
after a physical unit is provisioned and heartbeating. Until then
`/api/health` reports `hardware_connected: false`, GPS positions are manual or
simulated, and the UI labels them accordingly. Backend notification rows remain
in-app and marked `simulated`; external e-mail, Telegram and SMS are sent by
Node-RED and the ESP32 GSM path. Hosting makes the software testable on real
phones; it does not by itself make the tracking live.
