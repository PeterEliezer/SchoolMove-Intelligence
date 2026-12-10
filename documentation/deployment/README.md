# Deployment (backend on Railway/Render, frontend on Vercel)

This guide puts the web app online with HTTPS so it can be opened from a real
phone on any network. There is no native mobile app: the phone loads the same
responsive web frontend (Vercel) and calls the FastAPI backend (Railway or
Render).

```
Phone / desktop browser
        |
        v
Vercel  (static React build, HTTPS)
        |  REST/JSON  (VITE_API_BASE_URL)
        v
Railway/Render  (FastAPI + SQLite on a persistent volume, HTTPS)
```

The repository already contains the deployment files:

| File | Purpose |
| --- | --- |
| `Dockerfile` | Production image for the backend (runs Alembic then Uvicorn) |
| `.dockerignore` | Keeps the build context small and secrets out |
| `railway.json` | Railway build + health check configuration |
| `render.yaml` | Render blueprint (alternative to Railway) |
| `frontend/vercel.json` | Vercel build + SPA rewrite configuration |

---

## 0. Prerequisites

- The repository pushed to GitHub (`origin` already points at
  `https://github.com/PeterEliezer/SchoolMove-Intelligence.git`).
- A free [Railway](https://railway.app) account (or Render) and a
  [Vercel](https://vercel.com) account.
- Push the latest commits before importing the repo into either platform.

---

## 1. Deploy the backend (Railway)

Railway is recommended because it offers a persistent volume for SQLite, so the
database survives redeploys. Render's free tier has no persistent disk.

1. Railway -> **New Project** -> **Deploy from GitHub repo** -> select this repo.
   Railway reads `railway.json` and the root `Dockerfile`.
2. Add a volume to the service: **Settings -> Volumes -> New Volume**, mount path
   `/data`.
3. Add these **Variables**:

   | Variable | Value |
   | --- | --- |
   | `ENVIRONMENT` | `production` |
   | `SECRET_KEY` | a long random string (see below) |
   | `DATABASE_URL` | `sqlite:////data/schoolmove.db` (four slashes) |
   | `CORS_ORIGINS` | the Vercel URL, added in step 3 (`https://<app>.vercel.app`) |
   | `CORS_ORIGIN_REGEX` | optional, e.g. `^https://.*\.vercel\.app$` for previews |
   | `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` |

   Generate a secret key locally:

   ```powershell
   .\backend\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

4. **Settings -> Networking -> Generate Domain** to get a public HTTPS URL such
   as `https://schoolmove-api.up.railway.app`.
5. Deploy. The container runs `alembic upgrade head` automatically, then starts
   Uvicorn on the injected `$PORT`.
6. Verify: open `https://<railway-domain>/api/health`. You should see
   `"status":"ok"` and `"version":"1.0.0"`.

### Create the first accounts

The database starts empty after migrations. Run the seed scripts **inside the
deployed container** so they write to the mounted volume:

```powershell
npm install -g @railway/cli
railway login
railway link
railway ssh
# inside the container:
python scripts/seed_dev_users.py     # prints one-time passwords
python scripts/seed_sample_data.py   # optional sample data for a demo
exit
```

If your Railway plan has no SSH access, use the service's shell/console in the
dashboard and run the same two commands. Keep the printed passwords safe; treat
seeded sample records as demo data only, never as real student data.

---

## 2. Deploy the frontend (Vercel)

1. Vercel -> **Add New... -> Project** -> import the same GitHub repo.
2. Set **Root Directory** to `frontend`. Vercel detects Vite and reads
   `frontend/vercel.json` (build `npm run build`, output `dist`, SPA rewrite).
3. Add an **Environment Variable**:

   | Name | Value |
   | --- | --- |
   | `VITE_API_BASE_URL` | the Railway URL from step 1.6, e.g. `https://schoolmove-api.up.railway.app` |

   This is read **at build time**, so set it before the first deploy (or
   redeploy after changing it).
4. Deploy and note the URL, e.g. `https://schoolmove.vercel.app`.
5. Return to Railway and set `CORS_ORIGINS` to that exact URL, then redeploy or
   restart the backend service. `CORS_ORIGINS` is a comma-separated list of exact
   origins with no trailing slash.

---

## 3. Test on a real phone

1. Open the Vercel URL in the phone browser.
2. Sign in with an account created in step 1 (the one-time password printed by
   `seed_dev_users.py`).
3. Check the driver/parent bottom navigation and the fleet map.
4. Optionally use the browser's "Add to Home Screen" for an app-like shortcut
   (the app does not ship a full PWA manifest yet).

HTTPS is required for a smooth experience; both platforms provide it
automatically. Some browser features are restricted on plain HTTP, so always use
the HTTPS URLs.

---

## Alternative: Render

`render.yaml` describes a Docker web service with a 1 GB disk mounted at
`/data`. Import the repo in Render as a **Blueprint**. A persistent disk
requires a paid instance type (`plan: starter` in the blueprint); on the free
plan the filesystem is ephemeral and SQLite data is lost on redeploy. If you
must stay on Render's free tier, use Railway for the backend instead (or move
the database to managed PostgreSQL, which is a larger, separate change and is
not tested by this project).

---

## Security checklist before sharing the link

- [ ] `SECRET_KEY` is a long random value, not the development default.
- [ ] `ENVIRONMENT=production`.
- [ ] `CORS_ORIGINS` lists only your real frontend origin(s).
- [ ] No sample/real children's data is loaded for a public demo.
- [ ] The database volume is mounted and `DATABASE_URL` uses four slashes
      (`sqlite:////data/...`).
- [ ] Only one backend replica runs (SQLite is a single-writer file database).
- [ ] You have a way to back up `schoolmove.db` (download the volume or copy the
      file) before destructive changes.
- [ ] Access tokens are stored in browser `localStorage`; treat this as a pilot
      setup and add refresh/revocation and stronger session handling before
      handling real data.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Frontend says "Cannot reach the backend" | Wrong `VITE_API_BASE_URL` or backend down | Open `https://<backend>/api/health`; fix the env var and redeploy |
| Browser CORS error | Backend `CORS_ORIGINS` missing the frontend origin | Add the exact `https://...` origin (no trailing slash), redeploy backend |
| Data disappears after redeploy | No persistent volume, or wrong `DATABASE_URL` | Mount `/data`; set `DATABASE_URL=sqlite:////data/schoolmove.db` |
| 404 when refreshing a deep link | SPA rewrite missing | Confirm `frontend/vercel.json` and Root Directory `frontend` |
| First request hangs | Free-tier cold start | The client timeout is 15 s; the first request wakes the service |
| Health check fails on deploy | Migration or startup error | Read deploy logs; run `alembic upgrade head` output is in the logs |

---

## What is still simulated

Hosting does not change the hardware story: no GPS, fingerprint or device
ingestion is connected. `/api/health` reports `hardware_connected: false`, GPS
positions are manual or simulated, and the UI labels them accordingly. Hosting
makes the software testable on real phones; it does not make the tracking live.
