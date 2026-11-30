# Architecture (Phases 1–4)

## One system, one database

```
React + TypeScript (Vite, Tailwind)
        |  REST/JSON via Axios (VITE_API_BASE_URL)
        v
FastAPI backend  -- SQLAlchemy 2.x -->  SQLite3 (schoolmove.db)
        ^
        |  device REST endpoints (planned, authenticated)
   ESP32 + AS608 + GPS (+ optional SIM800L)
```

Administrators, drivers, parents and devices all use the **same** backend and the **same** database. There is no separate database per interface.

## Phase 1 components

| Component | Implementation |
| --- | --- |
| API | FastAPI app in `backend/app/main.py`, routers under `backend/app/api/` |
| Configuration | `pydantic-settings`, root `.env`, defaults in `backend/app/core/config.py` |
| Logging | `dictConfig` console logging, set up once at startup |
| Database engine | `create_engine` with `check_same_thread=False`, `PRAGMA foreign_keys=ON`, WAL |
| Sessions | `sessionmaker`, `get_db()` FastAPI dependency |
| Schema | SQLAlchemy declarative models in `backend/app/models/` |
| Migrations | Alembic, `render_as_batch=True` for SQLite DDL |
| Validation | Pydantic v2 response/request models |

## Phase 3 authentication flow

```
Browser (sessionStorage: JWT)
   |  Authorization: Bearer <token>  (Axios request interceptor)
   v
FastAPI oauth2_scheme -> decode_access_token -> get_current_user -> get_current_active_user
   |                                                        |
   |                                                        +-> require_roles(UserRole.ADMIN)
   v
SQLAlchemy User lookup in the same SQLite database
```

- Passwords are hashed with bcrypt in `app/core/security.py`; only `password_hash` is stored.
- JWTs are HS256, signed with `SECRET_KEY`, include `sub`/`role`/`iss`/`iat`/`exp`/`type`, and expire after `ACCESS_TOKEN_EXPIRE_MINUTES`.
- `app/core/dependencies.py` centralizes 401/403 handling. Feature routers opt into roles with `require_roles(...)`.
- The frontend maps backend `guardian` to the `/parent` workspace and restores sessions through `GET /api/auth/me`.
- There is no token revocation or refresh token in this phase; sign-out clears browser storage.

## Phase 4 people data access

```
Admin people screens  ─┐
                       ├─> /api/students, /api/guardians ─> FastAPI dependencies ─> SQLite
Parent child screen   ─┘                                   │
Driver workspace      ──> no people endpoints (403) <───────┘
```

- `app/api/people_access.py` centralizes role scoping: admins read all people, guardians read only students linked through `Guardian.user_id` and `StudentGuardian`, and drivers are denied with HTTP 403.
- Writes use `require_roles(UserRole.ADMIN)` directly in `students.py` and `guardians.py`; unauthenticated requests are rejected before role checks.
- `app/services/people.py` flattens SQLAlchemy relationship objects into Pydantic response models, so the UI receives guardian summaries on students and student summaries on guardians.
- List endpoints return `{ items, total, limit, offset }`; `q`, `status`, `limit` and `offset` are validated at the router boundary.
- Unique student codes and foreign-key `RESTRICT` relationships are translated into HTTP 409 responses instead of leaking database errors.
- Frontend Axios calls live in `src/services/people.ts` and reuse the Phase 3 bearer-token interceptor; route guards continue to enforce the backend role before rendering people screens.

## Data integrity decisions

- Enums are stored as their **values** (`active`, `boarding`, `fingerprint`, …) using portable SQLAlchemy `Enum` types with CHECK constraints.
- Foreign keys use explicit `ON DELETE` behaviour (`CASCADE`, `RESTRICT`, `SET NULL`).
- Unique constraints prevent duplicate stop order, duplicate bus/driver assignments, duplicate fingerprint template references and duplicate boarding/exiting events per student per trip.
- Coordinate columns have range CHECK constraints.
- `device_events.payload` uses SQLAlchemy JSON (stored as TEXT by SQLite).

## SQLite-only boundary

`Settings.is_sqlite` centralises SQLite-specific engine arguments. If a later phase requires PostgreSQL for a multi-school deployment, only `backend/app/database/session.py` and the Alembic environment need adjustment; models and business logic remain unchanged.
