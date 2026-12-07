"""Schemas for operational reports and history (Phase 13)."""

from datetime import date, datetime

from pydantic import BaseModel

from app.models.common import TripStatus, TripType
from app.schemas.assignments import StudentBriefResponse


class ReportTotals(BaseModel):
    students: int
    guardians: int
    buses: int
    drivers: int
    routes: int
    trips: int
    notifications: int
    incidents: int
    inspections: int


class AttendanceSummary(BaseModel):
    boarding_events: int
    exiting_events: int
    completed_trips: int
    trips_with_inspection: int
    trips_missing_inspection: int
    inspections_with_discrepancy: int


class ReportOverviewResponse(BaseModel):
    generated_at: datetime
    since: date | None = None
    until: date | None = None
    totals: ReportTotals
    trips_by_status: dict[str, int]
    incidents_by_type: dict[str, int]
    incidents_by_status: dict[str, int]
    attendance: AttendanceSummary


class TripHistoryItem(BaseModel):
    id: int
    route_id: int
    bus_id: int
    driver_id: int
    route_name: str
    bus_registration_number: str
    driver_name: str
    trip_type: TripType
    scheduled_start: datetime
    actual_start: datetime | None = None
    actual_end: datetime | None = None
    status: TripStatus
    expected_passengers: int
    boarded: int
    exited: int
    inspection_completed: bool
    inspection_discrepancy: bool
    inspection_completed_at: datetime | None = None


class TripHistoryResponse(BaseModel):
    items: list[TripHistoryItem]
    total: int
    limit: int
    offset: int
    since: date | None = None
    until: date | None = None


class IncidentReportResponse(BaseModel):
    generated_at: datetime
    since: date | None = None
    until: date | None = None
    total: int
    open: int
    investigating: int
    resolved: int
    closed: int
    by_type: dict[str, int]
    by_status: dict[str, int]


class AttendanceItem(BaseModel):
    student: StudentBriefResponse
    trips: int
    boarding_events: int
    exiting_events: int
    last_event_at: datetime | None = None


class AttendanceReportResponse(BaseModel):
    items: list[AttendanceItem]
    total: int
    limit: int
    offset: int
    since: date | None = None
    until: date | None = None


class ChildTripEntry(BaseModel):
    trip_id: int
    route_name: str
    bus_registration_number: str
    scheduled_start: datetime
    status: TripStatus
    boarded_at: datetime | None = None
    exited_at: datetime | None = None
    state: str


class ChildHistory(BaseModel):
    student: StudentBriefResponse
    trips: int
    items: list[ChildTripEntry]


class ChildrenHistoryResponse(BaseModel):
    children: list[ChildHistory]
    since: date | None = None
    until: date | None = None
