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
    phase: int = Field(description="Current implementation phase")
    timestamp: datetime
    database: DatabaseStatus
    hardware_connected: bool = Field(
        default=False,
        description="Always false in Phase 1; hardware is not connected in this prototype.",
    )
