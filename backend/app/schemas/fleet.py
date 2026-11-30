"""Schemas for bus, driver and route management (Phase 5)."""

from datetime import date

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.common import AssignmentStatus, BusStatus, PersonStatus, RouteStatus


class DriverLinkResponse(BaseModel):
    """A driver attached to a bus, with the assignment metadata."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    driver_code: str
    name: str
    effective_date: date
    status: AssignmentStatus


class BusLinkResponse(BaseModel):
    """A bus attached to a driver, with the assignment metadata."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    registration_number: str
    name: str | None = None
    status: BusStatus
    effective_date: date


class BusResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    registration_number: str
    name: str | None = None
    capacity: int
    device_id: str | None = None
    status: BusStatus
    drivers: list[DriverLinkResponse] = []


class BusCreate(BaseModel):
    registration_number: str = Field(min_length=2, max_length=50)
    name: str | None = Field(default=None, max_length=100)
    capacity: int = Field(default=40, ge=1, le=200)
    device_id: str | None = Field(default=None, max_length=100)
    status: BusStatus = BusStatus.ACTIVE

    @field_validator("registration_number", "device_id", mode="before")
    @classmethod
    def normalise_identifiers(cls, value: str | None) -> str | None:
        return value.strip().upper() if isinstance(value, str) else value


class BusUpdate(BaseModel):
    registration_number: str | None = Field(default=None, min_length=2, max_length=50)
    name: str | None = Field(default=None, max_length=100)
    capacity: int | None = Field(default=None, ge=1, le=200)
    device_id: str | None = Field(default=None, max_length=100)
    status: BusStatus | None = None

    @field_validator("registration_number", "device_id", mode="before")
    @classmethod
    def normalise_identifiers(cls, value: str | None) -> str | None:
        return value.strip().upper() if isinstance(value, str) else value


class DriverResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    username: str
    driver_code: str
    phone: str
    status: PersonStatus
    buses: list[BusLinkResponse] = []


class DriverCreate(BaseModel):
    user_id: int
    driver_code: str = Field(min_length=2, max_length=50)
    phone: str = Field(min_length=3, max_length=30)
    status: PersonStatus = PersonStatus.ACTIVE

    @field_validator("driver_code")
    @classmethod
    def normalise_code(cls, value: str) -> str:
        return value.strip().upper()


class DriverUpdate(BaseModel):
    user_id: int | None = None
    driver_code: str | None = Field(default=None, min_length=2, max_length=50)
    phone: str | None = Field(default=None, min_length=3, max_length=30)
    status: PersonStatus | None = None

    @field_validator("driver_code")
    @classmethod
    def normalise_code(cls, value: str | None) -> str | None:
        return value.strip().upper() if value is not None else None


class DriverLinkCreate(BaseModel):
    driver_id: int
    effective_date: date
    status: AssignmentStatus = AssignmentStatus.ACTIVE


class StopResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    route_id: int
    name: str
    latitude: float
    longitude: float
    sequence_number: int


class StopCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    sequence_number: int = Field(ge=1, le=1000)


class StopUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    sequence_number: int | None = Field(default=None, ge=1, le=1000)


class RouteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None = None
    status: RouteStatus
    stops: list[StopResponse] = []
    student_count: int = 0


class RouteCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    description: str | None = Field(default=None, max_length=1000)
    status: RouteStatus = RouteStatus.ACTIVE

    @field_validator("name")
    @classmethod
    def normalise_name(cls, value: str) -> str:
        return value.strip()


class RouteUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = Field(default=None, max_length=1000)
    status: RouteStatus | None = None

    @field_validator("name")
    @classmethod
    def normalise_name(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class BusListResponse(BaseModel):
    items: list[BusResponse]
    total: int
    limit: int
    offset: int


class DriverListResponse(BaseModel):
    items: list[DriverResponse]
    total: int
    limit: int
    offset: int


class RouteListResponse(BaseModel):
    items: list[RouteResponse]
    total: int
    limit: int
    offset: int
