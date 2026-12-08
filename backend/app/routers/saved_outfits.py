"""Saved outfits API endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from backend.app.db.session import get_db
from backend.app.models.outfit import SavedOutfit
from backend.app.repositories.saved_outfit_repository import (
    DuplicateSavedOutfitError,
    OutfitNotFoundError,
    SavedOutfitNotFoundError,
    SavedOutfitRepository,
)
from backend.app.routers._serializers import serialize_outfit_items
from backend.app.schemas.saved_outfit import (
    SavedOutfitResponse,
    SavedOutfitsCountResponse,
    SavedOutfitsListResponse,
    SavedOutfitsSortParam,
    SaveOutfitRequest,
)

router = APIRouter(prefix="/api/v1/saved-outfits", tags=["saved-outfits"])


def _serialize_saved_outfit(saved: SavedOutfit) -> SavedOutfitResponse:
    outfit = saved.outfit
    items = serialize_outfit_items(outfit)
    scores_are_stale = (
        outfit.combined_score is None
        or any(item.removed_from_wardrobe for item in items)
    )
    return SavedOutfitResponse(
        outfit_id=outfit.id,
        combination_key=outfit.combination_key,
        title=outfit.title,
        compatibility_score=outfit.compatibility_score,
        ranking_score=outfit.ranking_score,
        combined_score=outfit.combined_score,
        scores_are_stale=scores_are_stale,
        items=items,
        saved_at=saved.saved_at,
    )


@router.get(
    "",
    response_model=SavedOutfitsListResponse,
    summary="List saved outfits with sorting and pagination",
)
def list_saved_outfits(
    sort: SavedOutfitsSortParam = Query(default="recent"),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=6, ge=1, le=100),
    db: Session = Depends(get_db),
) -> SavedOutfitsListResponse:
    repo = SavedOutfitRepository(db)
    rows, total = repo.list_saved(sort=sort, offset=offset, limit=limit)
    return SavedOutfitsListResponse(
        items=[_serialize_saved_outfit(row) for row in rows],
        total=total,
        offset=offset,
        limit=limit,
        has_more=(offset + len(rows)) < total,
    )


@router.get(
    "/count",
    response_model=SavedOutfitsCountResponse,
    summary="Retrieve saved outfit count",
)
def get_saved_outfits_count(
    db: Session = Depends(get_db),
) -> SavedOutfitsCountResponse:
    repo = SavedOutfitRepository(db)
    return SavedOutfitsCountResponse(count=repo.count_saved())


@router.post(
    "",
    response_model=SavedOutfitResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save an existing generated outfit",
)
def save_outfit(
    payload: SaveOutfitRequest,
    db: Session = Depends(get_db),
) -> SavedOutfitResponse:
    repo = SavedOutfitRepository(db)
    try:
        saved = repo.save_outfit(payload.outfit_id)
        db.commit()
    except OutfitNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except DuplicateSavedOutfitError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc

    return _serialize_saved_outfit(saved)


@router.delete(
    "/{outfit_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a saved outfit",
)
def remove_saved_outfit(
    outfit_id: str,
    db: Session = Depends(get_db),
) -> Response:
    repo = SavedOutfitRepository(db)
    try:
        repo.remove_saved(outfit_id)
        db.commit()
    except SavedOutfitNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
