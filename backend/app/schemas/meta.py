"""Response schemas for the module-availability endpoint."""

from typing import Literal

from pydantic import BaseModel


class ModuleInfo(BaseModel):
    key: str
    name: str
    status: Literal["available", "planned"] = "planned"


class MetaResponse(BaseModel):
    app: str
    version: str
    modules: list[ModuleInfo]
