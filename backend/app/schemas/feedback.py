"""Pydantic schemas for outfit feedback."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from backend.app.schemas.recommendation import OutfitGarmentItemResponse

FeedbackValue = Literal["like", "dislike"]


class SetFeedbackRequest(BaseModel):
    """Payload to set like or dislike on an outfit."""

    feedback: FeedbackValue


class CreateFeedbackRequest(BaseModel):
    """Payload including outfit_id for POST /api/v1/feedback."""

    outfit_id: str = Field(..., min_length=1, max_length=64)
    feedback: FeedbackValue


class OutfitFeedbackResponse(BaseModel):
    """Serialized outfit feedback entry."""

    outfit_id: str
    feedback: FeedbackValue
    created_at: datetime
    updated_at: datetime


class FeedbackListResponse(BaseModel):
    """List of all outfit feedback entries."""

    items: list[OutfitFeedbackResponse]
    total: int


class LikedOutfitResponse(BaseModel):
    """Previously liked outfit with garment snapshots."""

    outfit_id: str
    combination_key: str
    title: str
    compatibility_score: float | None = None
    ranking_score: float | None = None
    combined_score: float | None = None
    items: list[OutfitGarmentItemResponse]
    liked_at: datetime


class LikedOutfitsListResponse(BaseModel):
    """List of previously liked outfits."""

    items: list[LikedOutfitResponse]
    total: int


class ResetFeedbackResponse(BaseModel):
    """Summary returned after resetting all feedback history."""

    cleared_count: int
