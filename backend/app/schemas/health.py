"""Pydantic response schemas for health and readiness checks."""

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Health check response payload."""

    status: str
    app_name: str
    version: str
    database: str
    storage_dir_exists: bool
