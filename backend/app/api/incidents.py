"""Safety centre: incident reporting and triage (Phase 12)."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.fleet_access import driver_profile_for
from app.api.incident_access import (
    get_visible_incident,
    incident_query_for,
    require_incident_manager,
    require_incident_reader,
    require_incident_reporter,
)
from app.database.session import get_db
from app.models.bus import Bus
from app.models.common import IncidentStatus, IncidentType, UserRole
from app.models.safety import Incident
from app.models.trip import Trip
from app.models.user import User
from app.schemas.incidents import (
    IncidentCreate,
    IncidentListResponse,
    IncidentResponse,
    IncidentUpdate,
)
from app.services.incident_responses import incident_to_response
from app.services.notifications import notify_incident

router = APIRouter(prefix="/incidents", tags=["safety"])


def _resolve_targets(
    db: Session, payload: IncidentCreate
) -> tuple[Trip | None, Bus | None]:
    trip = db.get(Trip, payload.trip_id) if payload.trip_id is not None else None
    if payload.trip_id is not None and trip is None:
        raise HTTPException(status_code=422, detail="trip_id must reference a trip")

    bus = db.get(Bus, payload.bus_id) if payload.bus_id is not None else None
    if payload.bus_id is not None and bus is None:
        raise HTTPException(status_code=422, detail="bus_id must reference a bus")

    if trip is not None:
        if bus is not None and bus.id != trip.bus_id:
            raise HTTPException(
                status_code=422, detail="bus_id must belong to the selected trip"
            )
        bus = trip.bus
    return trip, bus


@router.get("", response_model=IncidentListResponse, summary="List incidents (scoped by role)")
def list_incidents(
    q: str | None = Query(default=None, max_length=100),
    incident_type: IncidentType | None = Query(default=None),
    status_filter: IncidentStatus | None = Query(default=None, alias="status"),
    trip_id: int | None = Query(default=None, gt=0),
    bus_id: int | None = Query(default=None, gt=0),
    driver_id: int | None = Query(default=None, gt=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_incident_reader),
    db: Session = Depends(get_db),
) -> IncidentListResponse:
    query = incident_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(Incident.description.ilike(pattern))
    if incident_type is not None:
        query = query.where(Incident.incident_type == incident_type)
    if status_filter is not None:
        query = query.where(Incident.status == status_filter)
    if trip_id is not None:
        query = query.where(Incident.trip_id == trip_id)
    if bus_id is not None:
        query = query.where(Incident.bus_id == bus_id)
    if driver_id is not None:
        query = query.where(Incident.driver_id == driver_id)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    incidents = db.scalars(
        query.order_by(Incident.reported_at.desc(), Incident.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return IncidentListResponse(
        items=[incident_to_response(item) for item in incidents],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{incident_id}", response_model=IncidentResponse, summary="Incident details")
def read_incident(
    incident_id: int,
    user: User = Depends(require_incident_reader),
    db: Session = Depends(get_db),
) -> IncidentResponse:
    return incident_to_response(get_visible_incident(db, incident_id, user))


@router.post(
    "",
    response_model=IncidentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Report an incident",
)
def create_incident(
    payload: IncidentCreate,
    user: User = Depends(require_incident_reader),
    db: Session = Depends(get_db),
) -> IncidentResponse:
    trip, bus = _resolve_targets(db, payload)
    require_incident_reporter(db, user, trip, bus)

    profile = driver_profile_for(db, user)
    driver_id = trip.driver_id if trip is not None else (profile.id if profile else None)
    incident = Incident(
        trip_id=trip.id if trip is not None else None,
        bus_id=bus.id if bus is not None else None,
        driver_id=driver_id,
        incident_type=payload.incident_type,
        description=payload.description.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        reported_at=datetime.now(timezone.utc).replace(tzinfo=None),
        status=IncidentStatus.OPEN,
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    notify_incident(db, incident)
    return incident_to_response(incident)


@router.patch(
    "/{incident_id}",
    response_model=IncidentResponse,
    summary="Triage an incident (administrator only)",
)
def update_incident(
    incident_id: int,
    payload: IncidentUpdate,
    _admin: User = Depends(require_incident_manager),
    db: Session = Depends(get_db),
) -> IncidentResponse:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    changes = payload.model_dump(exclude_unset=True)
    if any(value is None for value in changes.values()):
        raise HTTPException(status_code=422, detail="Incident fields cannot be null")
    if "description" in changes:
        changes["description"] = changes["description"].strip()
    for field, value in changes.items():
        setattr(incident, field, value)
    db.commit()
    db.refresh(incident)
    return incident_to_response(incident)
