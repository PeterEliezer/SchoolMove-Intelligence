"""Conversion helpers that flatten fleet relationships into API responses."""

from app.models.bus import Bus, BusDriverAssignment
from app.models.common import AssignmentStatus
from app.models.driver import Driver
from app.models.route import Route
from app.schemas.fleet import (
    BusLinkResponse,
    BusResponse,
    DriverLinkResponse,
    DriverResponse,
    RouteResponse,
    StopResponse,
)


def driver_link_to_response(assignment: BusDriverAssignment) -> DriverLinkResponse:
    return DriverLinkResponse(
        id=assignment.driver.id,
        driver_code=assignment.driver.driver_code,
        name=assignment.driver.user.username if assignment.driver.user is not None else "",
        effective_date=assignment.effective_date,
        status=assignment.status,
    )


def bus_link_to_response(assignment: BusDriverAssignment) -> BusLinkResponse:
    return BusLinkResponse(
        id=assignment.bus.id,
        registration_number=assignment.bus.registration_number,
        name=assignment.bus.name,
        status=assignment.bus.status,
        effective_date=assignment.effective_date,
    )


def bus_to_response(bus: Bus) -> BusResponse:
    drivers = [
        driver_link_to_response(assignment)
        for assignment in bus.driver_assignments
        if assignment.driver is not None
    ]
    drivers.sort(key=lambda item: (item.effective_date, item.id), reverse=True)
    return BusResponse(
        id=bus.id,
        registration_number=bus.registration_number,
        name=bus.name,
        capacity=bus.capacity,
        device_id=bus.device_id,
        status=bus.status,
        drivers=drivers,
    )


def driver_to_response(driver: Driver) -> DriverResponse:
    buses = [
        bus_link_to_response(assignment)
        for assignment in driver.bus_assignments
        if assignment.bus is not None
    ]
    buses.sort(key=lambda item: (item.effective_date, item.id), reverse=True)
    return DriverResponse(
        id=driver.id,
        user_id=driver.user_id,
        username=driver.user.username if driver.user is not None else "",
        driver_code=driver.driver_code,
        phone=driver.phone,
        status=driver.status,
        buses=buses,
    )


def route_to_response(route: Route) -> RouteResponse:
    stops = [StopResponse.model_validate(stop) for stop in route.stops]
    stops.sort(key=lambda item: item.sequence_number)
    student_count = sum(
        1
        for assignment in route.student_assignments
        if assignment.status is AssignmentStatus.ACTIVE
    )
    return RouteResponse(
        id=route.id,
        name=route.name,
        description=route.description,
        status=route.status,
        stops=stops,
        student_count=student_count,
    )
