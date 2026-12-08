"""Explicit single-user preferences API endpoints."""

import json

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.app.db.session import get_db
from backend.app.repositories.preferences_repository import PreferencesRepository
from backend.app.schemas.preferences import (
    UpdatePreferencesRequest,
    UserPreferencesResponse,
)

router = APIRouter(prefix="/api/v1/preferences", tags=["preferences"])


@router.get(
    "",
    response_model=UserPreferencesResponse,
    summary="Retrieve persisted user style and color preferences",
)
def get_preferences(db: Session = Depends(get_db)) -> UserPreferencesResponse:
    repo = PreferencesRepository(db)
    styles, colors, updated_at = repo.get_preferences()
    return UserPreferencesResponse(
        styles=styles,  # type: ignore[arg-type]
        colors=colors,  # type: ignore[arg-type]
        updated_at=updated_at,  # type: ignore[arg-type]
    )


@router.put(
    "",
    response_model=UserPreferencesResponse,
    summary="Save explicit user style and color preferences",
)
def update_preferences(
    payload: UpdatePreferencesRequest,
    db: Session = Depends(get_db),
) -> UserPreferencesResponse:
    repo = PreferencesRepository(db)
    row = repo.save_preferences(
        styles=list(payload.styles),
        colors=list(payload.colors),
    )
    db.commit()
    return UserPreferencesResponse(
        styles=json.loads(row.preferred_styles_json),
        colors=json.loads(row.preferred_colors_json),
        updated_at=row.updated_at,
    )
