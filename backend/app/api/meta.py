"""Backend-driven module availability used by the application shells."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.meta import MetaResponse, ModuleInfo

router = APIRouter(tags=["meta"])

# Keys must match the frontend module keys used in navigation.
MODULES: list[ModuleInfo] = [
    ModuleInfo(key="foundation", name="System foundation", status="available"),
    ModuleInfo(key="ui", name="Application shell", status="available"),
    ModuleInfo(key="auth", name="Authentication", status="available"),
    ModuleInfo(key="students", name="Student management", status="available"),
    ModuleInfo(key="guardians", name="Guardian management", status="available"),
    ModuleInfo(key="fleet", name="Fleet management", status="available"),
    ModuleInfo(key="drivers", name="Driver management", status="available"),
    ModuleInfo(key="routes", name="Routes and stops", status="available"),
    ModuleInfo(key="assignments", name="Student transport assignments", status="available"),
    ModuleInfo(key="trips", name="Trip management", status="available"),
    ModuleInfo(key="fingerprint", name="Fingerprint enrollment", status="available"),
    ModuleInfo(key="boarding", name="Boarding and exiting", status="available"),
    ModuleInfo(key="gps", name="GPS and live map", status="available"),
    ModuleInfo(key="parent", name="Parent application", status="available"),
    ModuleInfo(key="driver", name="Driver application", status="available"),
    ModuleInfo(key="safety", name="Safety center", status="available"),
    ModuleInfo(key="notifications", name="Notifications", status="available"),
    ModuleInfo(key="reports", name="Reports", status="available"),
    ModuleInfo(key="hardware", name="Hardware integration", status="available"),
]


@router.get("/meta", response_model=MetaResponse, summary="Application version and module availability")
def get_meta(settings: Settings = Depends(get_settings)) -> MetaResponse:
    return MetaResponse(
        app=settings.app_name,
        version=settings.version,
        modules=MODULES,
    )
