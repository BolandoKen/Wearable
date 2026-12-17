"""Pydantic schemas for garment classification and wardrobe CRUD."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from backend.app.services.categories import DisplayCategory, MLCategory


class CategorySuggestionItem(BaseModel):
    """Aggregated 5-class display category probability entry."""

    category: DisplayCategory
    confidence: float


class DuplicateGarmentMatch(BaseModel):
    """Existing wardrobe garment matching the uploaded image hash."""

    id: str
    name: str
    display_category: DisplayCategory


class ClassifyGarmentResponse(BaseModel):
    """Response from multipart garment classification (no DB record created)."""

    upload_id: str
    predicted_ml_category: MLCategory
    predicted_display_category: DisplayCategory
    confidence: float
    display_confidence: float | None = None
    display_margin: float | None = None
    is_uncertain: bool = False
    top_suggestions: list[CategorySuggestionItem] = Field(default_factory=list)
    duplicate_match: DuplicateGarmentMatch | None = None
    embedding_dim: int
    encoder_version: str
    expires_at: datetime


class CreateGarmentRequest(BaseModel):
    """Confirmation payload to persist a staged garment upload."""

    upload_id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=255)
    display_category: DisplayCategory
    ml_category: MLCategory | None = None
    color: str | None = Field(default=None, max_length=64)


class UpdateGarmentRequest(BaseModel):
    """Metadata-only update payload (does not trigger re-embedding)."""

    name: str | None = Field(default=None, min_length=1, max_length=255)
    display_category: DisplayCategory | None = None
    ml_category: MLCategory | None = None
    color: str | None = Field(default=None, max_length=64)


class GarmentResponse(BaseModel):
    """Serialized wardrobe garment record."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    display_category: DisplayCategory
    ml_category: MLCategory
    predicted_display_category: DisplayCategory | None = None
    predicted_ml_category: MLCategory | None = None
    classification_confidence: float | None = None
    color: str | None = None
    image_url: str
    image_hash: str
    has_valid_embedding: bool
    created_at: datetime
    updated_at: datetime


class GarmentListResponse(BaseModel):
    """Paginated wardrobe listing."""

    items: list[GarmentResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class CategoryCountItem(BaseModel):
    """Category count entry for wardrobe statistics."""

    label: DisplayCategory
    count: int


class WardrobeStatsResponse(BaseModel):
    """Aggregate wardrobe counts per display category."""

    total_garments: int
    categories: list[CategoryCountItem]


GarmentSortParam = Literal["recent", "oldest", "name-asc", "name-desc"]
