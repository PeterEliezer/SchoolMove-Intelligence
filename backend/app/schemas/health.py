"""Response schemas for the health-check endpoint."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class DatabaseStatus(BaseModel):
    status: Literal["ok", "unavailable"]
    backend: str
    detail: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    app: str
    version: str
    timestamp: datetime
    database: DatabaseStatus
    hardware_connected: bool = Field(
        default=False,
        description=(
            "True only when an active registered device has sent a heartbeat within "
            "the configured timeout (default 180 seconds)."
        ),
    )
    devices_online: int = Field(
        default=0,
        ge=0,
        description="Number of active registered devices with a fresh heartbeat.",
    )
