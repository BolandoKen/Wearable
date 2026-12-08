"""Pydantic schemas for saved outfits."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from backend.app.schemas.recommendation import OutfitGarmentItemResponse

SavedOutfitsSortParam = Literal["recent", "oldest", "name-asc"]


class SaveOutfitRequest(BaseModel):
    """Request payload to save an existing generated outfit."""

    outfit_id: str = Field(..., min_length=1, max_length=64)


class SavedOutfitResponse(BaseModel):
    """Serialized saved outfit with historical/current scores and snapshots."""

    outfit_id: str
    combination_key: str
    title: str
    compatibility_score: float | None = None
    ranking_score: float | None = None
    combined_score: float | None = None
    scores_are_stale: bool = False
    items: list[OutfitGarmentItemResponse]
    saved_at: datetime


class SavedOutfitsListResponse(BaseModel):
    """Paginated saved outfits listing."""

    items: list[SavedOutfitResponse]
    total: int
    offset: int
    limit: int
    has_more: bool


class SavedOutfitsCountResponse(BaseModel):
    """Total count of saved outfits."""

    count: int
