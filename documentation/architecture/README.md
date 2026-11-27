# Architecture (Phase 1)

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

## Data integrity decisions

- Enums are stored as their **values** (`active`, `boarding`, `fingerprint`, …) using portable SQLAlchemy `Enum` types with CHECK constraints.
- Foreign keys use explicit `ON DELETE` behaviour (`CASCADE`, `RESTRICT`, `SET NULL`).
- Unique constraints prevent duplicate stop order, duplicate bus/driver assignments, duplicate fingerprint template references and duplicate boarding/exiting events per student per trip.
- Coordinate columns have range CHECK constraints.
- `device_events.payload` uses SQLAlchemy JSON (stored as TEXT by SQLite).

## SQLite-only boundary

`Settings.is_sqlite` centralises SQLite-specific engine arguments. If a later phase requires PostgreSQL for a multi-school deployment, only `backend/app/database/session.py` and the Alembic environment need adjustment; models and business logic remain unchanged.
