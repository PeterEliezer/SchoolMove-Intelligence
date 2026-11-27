"""Response schemas for the module-availability endpoint."""

from typing import Literal

from pydantic import BaseModel


class ModuleInfo(BaseModel):
    key: str
    name: str
    phase: int
    status: Literal["available", "planned"] = "planned"


class MetaResponse(BaseModel):
    app: str
    version: str
    phase: int
    phase_name: str
    modules: list[ModuleInfo]
