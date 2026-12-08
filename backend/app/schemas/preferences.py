"""Pydantic schemas for explicit single-user style and color preferences."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

StylePreference = Literal[
    "Minimal",
    "Casual",
    "Classic",
    "Tailored",
    "Sporty",
    "Relaxed",
]

ColorPreference = Literal[
    "Black",
    "White",
    "Gray",
    "Navy",
    "Beige",
    "Olive",
]


class UpdatePreferencesRequest(BaseModel):
    """Payload to replace explicit style and color preferences."""

    styles: list[StylePreference] = Field(default_factory=list)
    colors: list[ColorPreference] = Field(default_factory=list)


class UserPreferencesResponse(BaseModel):
    """Persisted explicit user preferences."""

    styles: list[StylePreference]
    colors: list[ColorPreference]
    updated_at: datetime | None = None
