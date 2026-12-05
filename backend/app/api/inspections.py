"""End-of-trip inspections with passenger/bus reconciliation (Phase 12)."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.inspection_access import (
    get_visible_inspection,
    inspection_query_for,
    require_inspection_manager,
    require_inspection_reader,
)
from app.api.trip_access import get_visible_trip
from app.database.session import get_db
from app.models.common import TripStatus, utcnow
from app.models.safety import BusInspection
from app.models.user import User
from app.schemas.inspections import (
    InspectionCreate,
    InspectionListResponse,
    InspectionResponse,
    InspectionUpdate,
)
from app.services.inspection_responses import inspection_to_response
from app.services.notifications import notify_inspection_discrepancy

router = APIRouter(tags=["safety"])


@router.get(
    "/inspections",
    response_model=InspectionListResponse,
    summary="List end-of-trip inspections (scoped by role)",
)
def list_inspections(
    trip_id: int | None = Query(default=None, gt=0),
    driver_id: int | None = Query(default=None, gt=0),
    discrepancy_reported: bool | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_inspection_reader),
    db: Session = Depends(get_db),
) -> InspectionListResponse:
    query = inspection_query_for(db, user)
    if trip_id is not None:
        query = query.where(BusInspection.trip_id == trip_id)
    if driver_id is not None:
        query = query.where(BusInspection.driver_id == driver_id)
    if discrepancy_reported is not None:
        query = query.where(
            BusInspection.discrepancy_reported == discrepancy_reported
        )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    inspections = db.scalars(
        query.order_by(BusInspection.completed_at.desc(), BusInspection.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return InspectionListResponse(
        items=[inspection_to_response(item) for item in inspections],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/inspections/{inspection_id}",
    response_model=InspectionResponse,
    summary="Inspection details",
)
def read_inspection(
    inspection_id: int,
    user: User = Depends(require_inspection_reader),
    db: Session = Depends(get_db),
) -> InspectionResponse:
    return inspection_to_response(
        get_visible_inspection(db, inspection_id, user)
    )


@router.get(
    "/trips/{trip_id}/inspection",
    response_model=InspectionResponse,
    summary="End-of-trip inspection for a trip",
)
def read_trip_inspection(
    trip_id: int,
    user: User = Depends(require_inspection_reader),
    db: Session = Depends(get_db),
) -> InspectionResponse:
    trip = get_visible_trip(db, trip_id, user)
    inspection = db.scalar(
        select(BusInspection).where(BusInspection.trip_id == trip.id)
    )
    if inspection is None:
        raise HTTPException(
            status_code=404, detail="This trip does not have an inspection yet"
        )
    return inspection_to_response(inspection)


@router.post(
    "/trips/{trip_id}/inspection",
    response_model=InspectionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Complete an end-of-trip inspection",
)
def create_trip_inspection(
    trip_id: int,
    payload: InspectionCreate,
    user: User = Depends(require_inspection_reader),
    db: Session = Depends(get_db),
) -> InspectionResponse:
    trip = get_visible_trip(db, trip_id, user)
    require_inspection_manager(db, trip, user)
    if trip.status is not TripStatus.COMPLETED:
        raise HTTPException(
            status_code=409,
            detail="Complete the trip before recording its end-of-trip inspection",
        )
    existing = db.scalar(
        select(BusInspection).where(BusInspection.trip_id == trip.id)
    )
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail="This trip already has an end-of-trip inspection",
        )

    inspection = BusInspection(
        trip_id=trip.id,
        driver_id=trip.driver_id,
        passenger_reconciled=payload.passenger_reconciled,
        bus_physically_inspected=payload.bus_physically_inspected,
        discrepancy_reported=payload.discrepancy_reported,
        notes=payload.notes.strip() if payload.notes else None,
        completed_at=utcnow(),
    )
    db.add(inspection)
    db.commit()
    db.refresh(inspection)
    if inspection.discrepancy_reported:
        notify_inspection_discrepancy(db, trip, inspection.notes)
    return inspection_to_response(inspection)


@router.patch(
    "/inspections/{inspection_id}",
    response_model=InspectionResponse,
    summary="Correct an end-of-trip inspection",
)
def update_inspection(
    inspection_id: int,
    payload: InspectionUpdate,
    user: User = Depends(require_inspection_reader),
    db: Session = Depends(get_db),
) -> InspectionResponse:
    inspection = get_visible_inspection(db, inspection_id, user)
    trip = inspection.trip
    require_inspection_manager(db, trip, user)

    changes = payload.model_dump(exclude_unset=True)
    if any(value is None for value in changes.values()):
        raise HTTPException(status_code=422, detail="Inspection fields cannot be null")
    if "notes" in changes and changes["notes"] is not None:
        changes["notes"] = changes["notes"].strip() or None

    was_discrepancy = inspection.discrepancy_reported
    for field, value in changes.items():
        setattr(inspection, field, value)
    db.commit()
    db.refresh(inspection)
    if not was_discrepancy and inspection.discrepancy_reported:
        notify_inspection_discrepancy(db, trip, inspection.notes)
    return inspection_to_response(inspection)
