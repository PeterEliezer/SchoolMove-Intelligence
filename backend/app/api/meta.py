"""Backend-driven module availability used by UI placeholder screens."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.core.version import CURRENT_PHASE, PHASE_NAME
from app.schemas.meta import MetaResponse, ModuleInfo

router = APIRouter(tags=["meta"])

# Keys must match the frontend module keys used in navigation.
MODULES: list[ModuleInfo] = [
    ModuleInfo(key="foundation", name="System foundation", phase=1, status="available"),
    ModuleInfo(key="ui", name="UI foundation", phase=2, status="available"),
    ModuleInfo(key="auth", name="Authentication", phase=3, status="available"),
    ModuleInfo(key="students", name="Student management", phase=4, status="available"),
    ModuleInfo(key="guardians", name="Guardian management", phase=4, status="available"),
    ModuleInfo(key="fleet", name="Fleet management", phase=5, status="available"),
    ModuleInfo(key="drivers", name="Driver management", phase=5, status="available"),
    ModuleInfo(key="routes", name="Routes and stops", phase=5, status="available"),
    ModuleInfo(
        key="assignments",
        name="Student transport assignments",
        phase=6,
        status="available",
    ),
    ModuleInfo(key="trips", name="Trip management", phase=7, status="available"),
    ModuleInfo(key="fingerprint", name="Fingerprint enrollment", phase=8, status="available"),
    ModuleInfo(key="boarding", name="Boarding and exiting", phase=9, status="available"),
    ModuleInfo(key="gps", name="GPS and live map", phase=10, status="available"),
    ModuleInfo(key="parent", name="Parent application", phase=11, status="available"),
    ModuleInfo(key="driver", name="Driver application", phase=12, status="available"),
    ModuleInfo(key="safety", name="Safety center", phase=12, status="available"),
    ModuleInfo(key="notifications", name="Notifications", phase=11, status="available"),
    ModuleInfo(key="reports", name="Reports", phase=13, status="available"),
    ModuleInfo(key="hardware", name="Hardware integration", phase=14),
]


@router.get("/meta", response_model=MetaResponse, summary="Current phase and module availability")
def get_meta(settings: Settings = Depends(get_settings)) -> MetaResponse:
    return MetaResponse(
        app=settings.app_name,
        version=settings.version,
        phase=CURRENT_PHASE,
        phase_name=PHASE_NAME,
        modules=MODULES,
    )
