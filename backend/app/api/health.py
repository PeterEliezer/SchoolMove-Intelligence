"""Health endpoint: liveness plus an actual SQLite connection check."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.logging import get_logger
from app.core.version import CURRENT_PHASE
from app.database.session import get_db
from app.schemas.health import DatabaseStatus, HealthResponse

router = APIRouter(tags=["health"])
logger = get_logger(__name__)


def check_database(db: Session) -> DatabaseStatus:
    try:
        db.execute(text("SELECT 1"))
        return DatabaseStatus(status="ok", backend="sqlite", detail="connection verified")
    except Exception as exc:  # pragma: no cover - defensive
        logger.warning("Database health check failed: %s", exc)
        return DatabaseStatus(status="unavailable", backend="sqlite", detail=str(exc)[:200])


@router.get("/health", response_model=HealthResponse, summary="API and SQLite health check")
def health(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    database = check_database(db)
    return HealthResponse(
        status="ok" if database.status == "ok" else "degraded",
        app=settings.app_name,
        version=settings.version,
        phase=CURRENT_PHASE,
        timestamp=datetime.now(timezone.utc),
        database=database,
    )
