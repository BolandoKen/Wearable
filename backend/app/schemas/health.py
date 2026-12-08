"""Pydantic response schemas for health and readiness checks."""

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Health check response payload."""

    status: str
    app_name: str
    version: str
    database: str
    storage_dir_exists: bool
    ml_classifier_status: str
    ml_device: str | None = None
    ml_recommender_status: str = "unloaded"
    ml_recommender_device: str | None = None
