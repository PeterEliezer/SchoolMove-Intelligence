"""Schemas for device provisioning, heartbeats and hardware telemetry.

The device API deliberately accepts only metadata: a matched fingerprint
template id, coordinates and timestamps. Raw biometric images never cross it.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.common import EventType, TripStatus
from app.schemas.boarding import BoardingEventResponse

DEVICE_ID_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9._:-]{2,99}$"


def _clean_optional(value: str | None) -> str | None:
    cleaned = value.strip() if isinstance(value, str) else None
    return cleaned or None


class DeviceRegisterRequest(BaseModel):
    """Provisioning payload. The device id is the identifier printed in firmware."""

    model_config = ConfigDict(extra="forbid")

    device_id: str = Field(min_length=3, max_length=100, pattern=DEVICE_ID_PATTERN)
    name: str | None = Field(default=None, max_length=100)
    bus_id: int | None = Field(default=None, gt=0)
    firmware_version: str | None = Field(default=None, max_length=40)

    @field_validator("device_id", mode="before")
    @classmethod
    def normalise_device_id(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value

    @field_validator("name", "firmware_version", mode="before")
    @classmethod
    def normalise_optional(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class DeviceRegisterResponse(BaseModel):
    """Returned once at provisioning time; `token` is never shown again."""

    id: int
    device_id: str
    name: str | None = None
    bus_id: int | None = None
    token: str
    token_type: Literal["device"] = "device"
    created_at: datetime


class DeviceUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, max_length=100)
    bus_id: int | None = Field(default=None, gt=0)
    is_active: bool | None = None

    @field_validator("name", mode="before")
    @classmethod
    def normalise_name(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class DeviceResponse(BaseModel):
    """Administrator view. Deliberately excludes the token hash."""

    id: int
    device_id: str
    name: str | None = None
    bus_id: int | None = None
    bus_registration_number: str | None = None
    is_active: bool
    online: bool
    firmware_version: str | None = None
    last_seen_at: datetime | None = None
    created_at: datetime


class DeviceListResponse(BaseModel):
    items: list[DeviceResponse]
    total: int


class DeviceTokenResponse(BaseModel):
    device_id: str
    token: str
    token_type: Literal["device"] = "device"


class HeartbeatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    firmware_version: str | None = Field(default=None, max_length=40)

    @field_validator("firmware_version", mode="before")
    @classmethod
    def normalise_firmware(cls, value: str | None) -> str | None:
        return _clean_optional(value)


class ActiveTripBrief(BaseModel):
    """Trip context the device needs to tag its telemetry."""

    id: int
    route_name: str
    bus_id: int
    status: TripStatus


class HeartbeatResponse(BaseModel):
    device_id: str
    server_time: datetime
    bus_id: int | None = None
    bus_registration_number: str | None = None
    active_trip: ActiveTripBrief | None = None
    heartbeat_interval_seconds: int


class DeviceStatusResponse(HeartbeatResponse):
    name: str | None = None
    is_active: bool
    firmware_version: str | None = None
    last_seen_at: datetime | None = None


class DeviceGpsRequest(BaseModel):
    """A position reported by the device itself; the bus comes from its token."""

    model_config = ConfigDict(extra="forbid")

    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0)
    recorded_at: datetime | None = None
    trip_id: int | None = Field(default=None, gt=0)


class DeviceFingerprintEventRequest(BaseModel):
    """A sensor-side match. The device sends the template id, never an image.

    `event_type="auto"` (the default) boards on the first scan and exits on the
    second, so the driver does not need extra controls.
    """

    model_config = ConfigDict(extra="forbid")

    sensor_template_id: str = Field(min_length=1, max_length=100)
    event_type: Literal["boarding", "exiting", "auto"] = "auto"
    trip_id: int | None = Field(default=None, gt=0)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("sensor_template_id", mode="before")
    @classmethod
    def normalise_template(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value


class DeviceFingerprintEventResponse(BaseModel):
    event_type: EventType
    student_id: int
    trip_id: int
    event: BoardingEventResponse
