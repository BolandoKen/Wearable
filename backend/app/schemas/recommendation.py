"""Pydantic schemas for outfit generation, ranking, and outfit retrieval."""

from datetime import datetime

from pydantic import BaseModel, Field


class OutfitGarmentItemResponse(BaseModel):
    """Garment entry within a recommended or persisted outfit."""

    garment_id: str | None = None
    position: int
    name: str
    display_category: str
    ml_category: str
    image_url: str | None = None
    removed_from_wardrobe: bool = False


class OutfitRecommendationResponse(BaseModel):
    """Ranked outfit recommendation with separate base, preference, and personalized scores."""

    id: str
    combination_key: str
    rank: int | None = None
    title: str
    compatibility_score: float | None = None
    ranking_score: float | None = None
    combined_score: float | None = None
    base_score: float | None = None
    preference_score: float = 0.0
    personalized_score: float | None = None
    is_strongest_match: bool = False
    items: list[OutfitGarmentItemResponse]
    created_at: datetime
    updated_at: datetime


class GenerateRecommendationsRequest(BaseModel):
    """Request body for generating and ranking wardrobe outfit combinations."""

    top_k: int = Field(default=10, ge=1, le=50)
    seen_combination_keys: list[str] = Field(default_factory=list)
    recent_combination_keys: list[str] = Field(default_factory=list)
    diversify: bool = True


class RecommendationsListResponse(BaseModel):
    """Structured recommendation response handling empty/missing-category states."""

    items: list[OutfitRecommendationResponse]
    total_candidates: int
    evaluated_candidates: int
    excluded_feedback_count: int = 0
    exploration_cycled: bool = False
    truncated: bool = False
    missing_categories: list[str]
    skipped_garment_ids: list[str]
    generated_at: datetime
