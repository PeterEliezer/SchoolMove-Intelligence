"""Schemas for student transport assignments (Phase 6)."""

from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.models.common import AssignmentStatus, BusStatus, PersonStatus, RouteStatus


class StudentBriefResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    student_code: str
    first_name: str
    last_name: str
    class_name: str | None = None
    status: PersonStatus


class RouteBriefResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    status: RouteStatus


class BusBriefResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    registration_number: str
    name: str | None = None
    status: BusStatus


class StopBriefResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    sequence_number: int


class TransportAssignmentResponse(BaseModel):
    """A student's route/bus/stop assignment with readable nested records."""

    id: int
    student_id: int
    route_id: int
    bus_id: int | None = None
    pickup_stop_id: int | None = None
    dropoff_stop_id: int | None = None
    effective_date: date
    status: AssignmentStatus
    student: StudentBriefResponse
    route: RouteBriefResponse
    bus: BusBriefResponse | None = None
    pickup_stop: StopBriefResponse | None = None
    dropoff_stop: StopBriefResponse | None = None


class TransportAssignmentCreate(BaseModel):
    student_id: int = Field(gt=0)
    route_id: int = Field(gt=0)
    bus_id: int | None = Field(default=None, gt=0)
    pickup_stop_id: int | None = Field(default=None, gt=0)
    dropoff_stop_id: int | None = Field(default=None, gt=0)
    effective_date: date
    status: AssignmentStatus = AssignmentStatus.ACTIVE


class TransportAssignmentUpdate(BaseModel):
    student_id: int | None = Field(default=None, gt=0)
    route_id: int | None = Field(default=None, gt=0)
    bus_id: int | None = Field(default=None, gt=0)
    pickup_stop_id: int | None = Field(default=None, gt=0)
    dropoff_stop_id: int | None = Field(default=None, gt=0)
    effective_date: date | None = None
    status: AssignmentStatus | None = None


class TransportAssignmentListResponse(BaseModel):
    items: list[TransportAssignmentResponse]
    total: int
    limit: int
    offset: int
