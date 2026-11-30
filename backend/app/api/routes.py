"""Route and stop management with role-scoped reads and administrator-only writes."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.fleet_access import get_visible_route, require_fleet_reader, route_query_for
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.common import RouteStatus, UserRole
from app.models.route import Route, Stop, StudentTransportAssignment
from app.models.user import User
from app.schemas.fleet import (
    RouteCreate,
    RouteListResponse,
    RouteResponse,
    RouteUpdate,
    StopCreate,
    StopResponse,
    StopUpdate,
)
from app.services.fleet import route_to_response

router = APIRouter(prefix="/routes", tags=["routes"])
stops_router = APIRouter(prefix="/stops", tags=["stops"])

admin_only = require_roles(UserRole.ADMIN)


def _route_by_name(db: Session, value: str) -> Route | None:
    return db.scalar(select(Route).where(Route.name == value))


def _stop_sequence_taken(
    db: Session, route_id: int, sequence_number: int, current_stop_id: int | None = None
) -> bool:
    stop = db.scalar(
        select(Stop).where(
            Stop.route_id == route_id, Stop.sequence_number == sequence_number
        )
    )
    return stop is not None and stop.id != current_stop_id


@router.get("", response_model=RouteListResponse, summary="List routes (scoped by role)")
def list_routes(
    q: str | None = Query(default=None, max_length=100),
    status_filter: RouteStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_fleet_reader),
    db: Session = Depends(get_db),
) -> RouteListResponse:
    query = route_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(Route.name.ilike(pattern), Route.description.ilike(pattern))
        )
    if status_filter is not None:
        query = query.where(Route.status == status_filter)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    routes = db.scalars(query.order_by(Route.name).limit(limit).offset(offset)).all()
    return RouteListResponse(
        items=[route_to_response(route) for route in routes],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{route_id}", response_model=RouteResponse, summary="Route details and stops")
def read_route(
    route_id: int,
    user: User = Depends(require_fleet_reader),
    db: Session = Depends(get_db),
) -> RouteResponse:
    return route_to_response(get_visible_route(db, route_id, user))


@router.post(
    "",
    response_model=RouteResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a route (administrator only)",
)
def create_route(
    payload: RouteCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> RouteResponse:
    if _route_by_name(db, payload.name) is not None:
        raise HTTPException(status_code=409, detail="Route name is already registered")

    route = Route(**payload.model_dump())
    db.add(route)
    db.commit()
    db.refresh(route)
    return route_to_response(route)


@router.patch(
    "/{route_id}",
    response_model=RouteResponse,
    summary="Update a route (administrator only)",
)
def update_route(
    route_id: int,
    payload: RouteUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> RouteResponse:
    route = db.get(Route, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="Route not found")

    changes = payload.model_dump(exclude_unset=True)
    new_name = changes.get("name")
    if new_name and new_name != route.name:
        if _route_by_name(db, new_name) is not None:
            raise HTTPException(status_code=409, detail="Route name is already registered")
    for field, value in changes.items():
        setattr(route, field, value)
    db.commit()
    db.refresh(route)
    return route_to_response(route)


@router.delete(
    "/{route_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a route (administrator only)",
)
def delete_route(
    route_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    route = db.get(Route, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="Route not found")
    try:
        db.delete(route)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Route is referenced by trips and cannot be deleted"
        ) from exc


@router.get(
    "/{route_id}/stops",
    response_model=list[StopResponse],
    summary="Ordered stops on a route",
)
def list_route_stops(
    route_id: int,
    user: User = Depends(require_fleet_reader),
    db: Session = Depends(get_db),
) -> list[StopResponse]:
    route = get_visible_route(db, route_id, user)
    return [
        StopResponse.model_validate(stop)
        for stop in sorted(route.stops, key=lambda item: item.sequence_number)
    ]


@router.post(
    "/{route_id}/stops",
    response_model=StopResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a stop to a route (administrator only)",
)
def create_stop(
    route_id: int,
    payload: StopCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> StopResponse:
    if db.get(Route, route_id) is None:
        raise HTTPException(status_code=404, detail="Route not found")
    if _stop_sequence_taken(db, route_id, payload.sequence_number):
        raise HTTPException(
            status_code=409, detail="A stop with this sequence number already exists on the route"
        )

    stop = Stop(route_id=route_id, **payload.model_dump())
    db.add(stop)
    db.commit()
    db.refresh(stop)
    return StopResponse.model_validate(stop)


@stops_router.patch(
    "/{stop_id}",
    response_model=StopResponse,
    summary="Update a stop (administrator only)",
)
def update_stop(
    stop_id: int,
    payload: StopUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> StopResponse:
    stop = db.get(Stop, stop_id)
    if stop is None:
        raise HTTPException(status_code=404, detail="Stop not found")

    changes = payload.model_dump(exclude_unset=True)
    sequence = changes.get("sequence_number")
    if sequence is not None and _stop_sequence_taken(db, stop.route_id, sequence, stop_id):
        raise HTTPException(
            status_code=409, detail="A stop with this sequence number already exists on the route"
        )
    for field, value in changes.items():
        setattr(stop, field, value)
    db.commit()
    db.refresh(stop)
    return StopResponse.model_validate(stop)


@stops_router.delete(
    "/{stop_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a stop (administrator only)",
)
def delete_stop(
    stop_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    stop = db.get(Stop, stop_id)
    if stop is None:
        raise HTTPException(status_code=404, detail="Stop not found")

    referenced = db.scalar(
        select(StudentTransportAssignment).where(
            or_(
                StudentTransportAssignment.pickup_stop_id == stop_id,
                StudentTransportAssignment.dropoff_stop_id == stop_id,
            )
        )
    )
    if referenced is not None:
        raise HTTPException(
            status_code=409, detail="Stop is used by a student transport assignment"
        )
    db.delete(stop)
    db.commit()
