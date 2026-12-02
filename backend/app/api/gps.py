"""GPS position ingestion, history and the live fleet map (Phase 10).

Positions are explicit about their source (`device`, `simulation` or `manual`),
so simulated demo data is never presented as live hardware. Authenticated device
ingestion (`POST /api/devices/gps`) arrives with the hardware phase and will use
the same validation and storage.
"""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.gps_access import (
    get_visible_position,
    gps_position_query_for,
    require_gps_reader,
    require_position_manager,
)
from app.api.trip_access import get_visible_trip, require_trip_reader
from app.database.session import get_db
from app.models.bus import Bus
from app.models.common import GpsSource
from app.models.events import GpsPosition
from app.models.trip import Trip
from app.models.user import User
from app.schemas.gps import (
    GpsLatestResponse,
    GpsPositionCreate,
    GpsPositionListResponse,
    GpsPositionResponse,
)
from app.services.gps import position_to_response

router = APIRouter(tags=["gps"])


def _bus_or_422(db: Session, bus_id: int) -> Bus:
    bus = db.get(Bus, bus_id)
    if bus is None:
        raise HTTPException(status_code=422, detail="bus_id must reference a bus")
    return bus


def _trip_for_bus(db: Session, trip_id: int | None, bus_id: int) -> Trip | None:
    if trip_id is None:
        return None
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=422, detail="trip_id must reference a trip")
    if trip.bus_id != bus_id:
        raise HTTPException(
            status_code=422, detail="trip_id must belong to the selected bus"
        )
    return trip


def _utc_naive(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


@router.get(
    "/gps-positions",
    response_model=GpsPositionListResponse,
    summary="List GPS positions (scoped by role)",
)
def list_gps_positions(
    bus_id: int | None = Query(default=None, gt=0),
    trip_id: int | None = Query(default=None, gt=0),
    source: GpsSource | None = Query(default=None),
    since: datetime | None = Query(default=None),
    until: datetime | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_gps_reader),
    db: Session = Depends(get_db),
) -> GpsPositionListResponse:
    query = gps_position_query_for(db, user)
    if bus_id is not None:
        query = query.where(GpsPosition.bus_id == bus_id)
    if trip_id is not None:
        query = query.where(GpsPosition.trip_id == trip_id)
    if source is not None:
        query = query.where(GpsPosition.source == source)
    if since is not None:
        query = query.where(GpsPosition.recorded_at >= _utc_naive(since))
    if until is not None:
        query = query.where(GpsPosition.recorded_at <= _utc_naive(until))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    positions = db.scalars(
        query.order_by(GpsPosition.recorded_at.desc(), GpsPosition.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return GpsPositionListResponse(
        items=[position_to_response(position) for position in positions],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/gps-positions/latest",
    response_model=GpsLatestResponse,
    summary="Latest GPS position for each visible bus",
)
def latest_gps_positions(
    user: User = Depends(require_gps_reader),
    db: Session = Depends(get_db),
) -> GpsLatestResponse:
    ranked = (
        gps_position_query_for(db, user)
        .with_only_columns(
            GpsPosition.id.label("id"),
            func.row_number()
            .over(
                partition_by=GpsPosition.bus_id,
                order_by=(GpsPosition.recorded_at.desc(), GpsPosition.id.desc()),
            )
            .label("row_number"),
        )
        .subquery()
    )
    latest_ids = select(ranked.c.id).where(ranked.c.row_number == 1)
    positions = db.scalars(
        select(GpsPosition)
        .where(GpsPosition.id.in_(latest_ids))
        .order_by(GpsPosition.recorded_at.desc(), GpsPosition.id.desc())
    ).all()
    items = [position_to_response(position) for position in positions]
    return GpsLatestResponse(items=items, count=len(items))


@router.get(
    "/gps-positions/{position_id}",
    response_model=GpsPositionResponse,
    summary="GPS position details (scoped by role)",
)
def read_gps_position(
    position_id: int,
    user: User = Depends(require_gps_reader),
    db: Session = Depends(get_db),
) -> GpsPositionResponse:
    return position_to_response(get_visible_position(db, position_id, user))


@router.post(
    "/gps-positions",
    response_model=GpsPositionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record a GPS position",
)
def create_gps_position(
    payload: GpsPositionCreate,
    user: User = Depends(require_gps_reader),
    db: Session = Depends(get_db),
) -> GpsPositionResponse:
    bus = _bus_or_422(db, payload.bus_id)
    trip = _trip_for_bus(db, payload.trip_id, bus.id)
    require_position_manager(db, user, bus.id, trip)

    recorded_at = (
        _utc_naive(payload.recorded_at)
        if payload.recorded_at is not None
        else datetime.now(timezone.utc).replace(tzinfo=None)
    )
    if recorded_at > datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=5):
        raise HTTPException(
            status_code=422, detail="recorded_at must not be in the future"
        )

    position = GpsPosition(
        bus_id=bus.id,
        trip_id=trip.id if trip is not None else None,
        latitude=payload.latitude,
        longitude=payload.longitude,
        accuracy=payload.accuracy,
        recorded_at=recorded_at,
        source=payload.source,
    )
    db.add(position)
    db.commit()
    db.refresh(position)
    return position_to_response(position)


@router.get(
    "/trips/{trip_id}/track",
    response_model=GpsPositionListResponse,
    summary="Ordered GPS track for a trip (scoped by role)",
)
def read_trip_track(
    trip_id: int,
    limit: int = Query(default=500, ge=1, le=5000),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> GpsPositionListResponse:
    trip = get_visible_trip(db, trip_id, user)
    query = select(GpsPosition).where(GpsPosition.trip_id == trip.id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    positions = db.scalars(
        query.order_by(GpsPosition.recorded_at.asc(), GpsPosition.id.asc())
        .limit(limit)
        .offset(offset)
    ).all()
    return GpsPositionListResponse(
        items=[position_to_response(position) for position in positions],
        total=total,
        limit=limit,
        offset=offset,
    )
