"""Flatten inspection relationships into API responses."""

from app.models.safety import BusInspection
from app.schemas.inspections import InspectionResponse, InspectionTripBrief
from app.schemas.trips import DriverBriefResponse


def inspection_to_response(inspection: BusInspection) -> InspectionResponse:
    trip = inspection.trip
    driver = inspection.driver
    return InspectionResponse(
        id=inspection.id,
        trip_id=inspection.trip_id,
        driver_id=inspection.driver_id,
        passenger_reconciled=inspection.passenger_reconciled,
        bus_physically_inspected=inspection.bus_physically_inspected,
        discrepancy_reported=inspection.discrepancy_reported,
        notes=inspection.notes,
        completed_at=inspection.completed_at,
        trip=InspectionTripBrief(
            id=trip.id,
            route_name=trip.route.name if trip.route is not None else "",
            bus_registration_number=(
                trip.bus.registration_number if trip.bus is not None else ""
            ),
            scheduled_start=trip.scheduled_start,
            status=trip.status,
        ),
        driver=DriverBriefResponse(
            id=driver.id,
            driver_code=driver.driver_code,
            name=driver.user.username if driver.user is not None else "",
            status=driver.status,
        ),
    )
