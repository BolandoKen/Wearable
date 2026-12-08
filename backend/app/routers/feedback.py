"""Outfit feedback API endpoints (like, dislike, previously liked, reset)."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from backend.app.db.session import get_db
from backend.app.models.outfit import OutfitFeedback
from backend.app.repositories.feedback_repository import FeedbackRepository
from backend.app.repositories.saved_outfit_repository import OutfitNotFoundError
from backend.app.routers._serializers import serialize_outfit_items
from backend.app.schemas.feedback import (
    CreateFeedbackRequest,
    FeedbackListResponse,
    LikedOutfitResponse,
    LikedOutfitsListResponse,
    OutfitFeedbackResponse,
    ResetFeedbackResponse,
    SetFeedbackRequest,
)

router = APIRouter(prefix="/api/v1/feedback", tags=["feedback"])


def _serialize_feedback(entry: OutfitFeedback) -> OutfitFeedbackResponse:
    return OutfitFeedbackResponse(
        outfit_id=entry.outfit_id,
        feedback=entry.feedback,  # type: ignore[arg-type]
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )


@router.get(
    "",
    response_model=FeedbackListResponse,
    summary="Retrieve all outfit feedback history",
)
def list_feedback(db: Session = Depends(get_db)) -> FeedbackListResponse:
    repo = FeedbackRepository(db)
    entries = repo.list_all()
    return FeedbackListResponse(
        items=[_serialize_feedback(e) for e in entries],
        total=len(entries),
    )


@router.get(
    "/liked",
    response_model=LikedOutfitsListResponse,
    summary="Retrieve previously liked outfits",
)
def list_liked_outfits(db: Session = Depends(get_db)) -> LikedOutfitsListResponse:
    repo = FeedbackRepository(db)
    entries = repo.list_liked_outfits()
    items = [
        LikedOutfitResponse(
            outfit_id=entry.outfit.id,
            combination_key=entry.outfit.combination_key,
            title=entry.outfit.title,
            compatibility_score=entry.outfit.compatibility_score,
            ranking_score=entry.outfit.ranking_score,
            combined_score=entry.outfit.combined_score,
            items=serialize_outfit_items(entry.outfit),
            liked_at=entry.updated_at,
        )
        for entry in entries
    ]
    return LikedOutfitsListResponse(items=items, total=len(items))


@router.post(
    "",
    response_model=OutfitFeedbackResponse,
    summary="Set like or dislike feedback for an outfit",
)
def post_feedback(
    payload: CreateFeedbackRequest,
    db: Session = Depends(get_db),
) -> OutfitFeedbackResponse:
    repo = FeedbackRepository(db)
    try:
        entry = repo.upsert_feedback(payload.outfit_id, payload.feedback)
        db.commit()
    except OutfitNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    return _serialize_feedback(entry)


@router.put(
    "/{outfit_id}",
    response_model=OutfitFeedbackResponse,
    summary="Set or update like/dislike feedback for an outfit",
)
def put_feedback(
    outfit_id: str,
    payload: SetFeedbackRequest,
    db: Session = Depends(get_db),
) -> OutfitFeedbackResponse:
    repo = FeedbackRepository(db)
    try:
        entry = repo.upsert_feedback(outfit_id, payload.feedback)
        db.commit()
    except OutfitNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    return _serialize_feedback(entry)


@router.delete(
    "/{outfit_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove feedback for a specific outfit",
)
def delete_feedback(
    outfit_id: str,
    db: Session = Depends(get_db),
) -> Response:
    repo = FeedbackRepository(db)
    try:
        repo.delete_feedback(outfit_id)
        db.commit()
    except OutfitNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "",
    response_model=ResetFeedbackResponse,
    summary="Reset all like and dislike feedback history",
)
def reset_all_feedback(db: Session = Depends(get_db)) -> ResetFeedbackResponse:
    """Clear all feedback while preserving garments, saved outfits, and preferences."""
    repo = FeedbackRepository(db)
    cleared = repo.reset_all()
    db.commit()
    return ResetFeedbackResponse(cleared_count=cleared)
