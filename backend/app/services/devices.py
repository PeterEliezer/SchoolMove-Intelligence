"""Device credentials, heartbeat evaluation and active-trip lookup."""

import hashlib
import secrets
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.common import TripStatus, utcnow
from app.models.device import Device
from app.models.trip import Trip

DEVICE_TOKEN_PREFIX = "smd_"
DEVICE_TOKEN_BYTES = 32


def generate_device_token() -> str:
    """Create a high-entropy opaque token shown to the device exactly once."""
    return f"{DEVICE_TOKEN_PREFIX}{secrets.token_urlsafe(DEVICE_TOKEN_BYTES)}"


def hash_device_token(token: str) -> str:
    """Store only a deterministic hash; tokens are random enough that a plain hash is safe."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def device_is_online(
    device: Device,
    *,
    now: datetime | None = None,
    timeout_seconds: int,
) -> bool:
    if not device.is_active or device.last_seen_at is None:
        return False
    current = now or utcnow()
    return device.last_seen_at >= current - timedelta(seconds=timeout_seconds)


def online_device_query_cutoff(settings: Settings, now: datetime | None = None) -> datetime:
    return (now or utcnow()) - timedelta(seconds=settings.device_heartbeat_timeout_seconds)


def active_trip_for_bus(db: Session, bus_id: int | None) -> Trip | None:
    """The most recently started active trip for a bus, if any.

    The free tier and the pilot both have one bus per trip window; taking the
    newest active trip keeps telemetry attached to the trip actually running.
    """
    if bus_id is None:
        return None
    return db.scalar(
        select(Trip)
        .where(Trip.bus_id == bus_id, Trip.status == TripStatus.ACTIVE)
        .order_by(
            Trip.actual_start.is_(None),
            Trip.actual_start.desc(),
            Trip.scheduled_start.desc(),
            Trip.id.desc(),
        )
    )
