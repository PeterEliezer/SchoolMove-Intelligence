"""Health endpoint: liveness, database connectivity and hardware presence."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.logging import get_logger
from app.database.session import get_db
from app.models.common import utcnow
from app.models.device import Device
from app.schemas.health import DatabaseStatus, HealthResponse

router = APIRouter(tags=["health"])
logger = get_logger(__name__)


def check_database(db: Session) -> DatabaseStatus:
    backend = db.get_bind().dialect.name
    try:
        db.execute(text("SELECT 1"))
        return DatabaseStatus(status="ok", backend=backend, detail="connection verified")
    except Exception as exc:  # pragma: no cover - defensive
        logger.warning("Database health check failed: %s", exc)
        return DatabaseStatus(status="unavailable", backend=backend, detail=str(exc)[:200])


def count_online_devices(db: Session, settings: Settings) -> int:
    """Count active devices whose most recent heartbeat is still fresh."""
    cutoff = utcnow() - timedelta(seconds=settings.device_heartbeat_timeout_seconds)
    return (
        db.scalar(
            select(func.count())
            .select_from(Device)
            .where(
                Device.is_active.is_(True),
                Device.last_seen_at.is_not(None),
                Device.last_seen_at >= cutoff,
            )
        )
        or 0
    )


@router.get("/health", response_model=HealthResponse, summary="API, database and hardware health check")
def health(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    database = check_database(db)
    devices_online = count_online_devices(db, settings) if database.status == "ok" else 0
    return HealthResponse(
        status="ok" if database.status == "ok" else "degraded",
        app=settings.app_name,
        version=settings.version,
        timestamp=datetime.now(timezone.utc),
        database=database,
        hardware_connected=devices_online > 0,
        devices_online=devices_online,
    )
