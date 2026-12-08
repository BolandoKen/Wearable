"""Outfit generation, ranking, and outfit retrieval API endpoints."""

from datetime import datetime, timezone
from itertools import islice, product

import anyio
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from backend.app.core.config import Settings, get_settings
from backend.app.db.session import get_db
from backend.app.models.outfit import Outfit, build_combination_key
from backend.app.repositories.outfit_repository import OutfitRepository
from backend.app.schemas.recommendation import (
    GenerateRecommendationsRequest,
    OutfitGarmentItemResponse,
    OutfitRecommendationResponse,
    RecommendationsListResponse,
)
from backend.app.services.ml_recommender import (
    OutfitRecommendationService,
    RecommendationModelInitError,
    get_outfit_recommendation_service,
)

router = APIRouter(prefix="/api/v1", tags=["recommendations"])


def _serialize_outfit(
    outfit: Outfit, rank: int | None = None
) -> OutfitRecommendationResponse:
    items = [
        OutfitGarmentItemResponse(
            garment_id=item.garment_id,
            position=item.position,
            name=item.garment_name_snapshot,
            display_category=item.display_category_snapshot,
            ml_category=item.ml_category_snapshot,
            image_url=(
                f"/api/v1/garments/{item.garment_id}/image"
                if item.garment_id is not None
                else None
            ),
            removed_from_wardrobe=item.garment_id is None,
        )
        for item in sorted(outfit.items, key=lambda x: x.position)
    ]
    return OutfitRecommendationResponse(
        id=outfit.id,
        combination_key=outfit.combination_key,
        rank=rank,
        title=outfit.title,
        compatibility_score=outfit.compatibility_score,
        ranking_score=outfit.ranking_score,
        combined_score=outfit.combined_score,
        items=items,
        created_at=outfit.created_at,
        updated_at=outfit.updated_at,
    )


@router.post(
    "/recommendations/generate",
    response_model=RecommendationsListResponse,
    summary="Generate and rank outfits from persisted wardrobe embeddings",
)
async def generate_recommendations(
    payload: GenerateRecommendationsRequest | None = None,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    recommender: OutfitRecommendationService = Depends(
        get_outfit_recommendation_service
    ),
) -> RecommendationsListResponse:
    """Generate (Tops, Bottoms, Shoes) outfits using cached SQLite embeddings."""
    top_k = payload.top_k if payload is not None else 10
    repo = OutfitRepository(db)
    pool = repo.load_candidate_pool()

    now = datetime.now(timezone.utc)
    if pool.missing_categories:
        return RecommendationsListResponse(
            items=[],
            total_candidates=0,
            evaluated_candidates=0,
            truncated=False,
            missing_categories=pool.missing_categories,
            skipped_garment_ids=pool.skipped_garment_ids,
            generated_at=now,
        )

    total_candidates = len(pool.tops) * len(pool.bottoms) * len(pool.shoes)
    max_candidates = settings.max_recommendation_candidates
    truncated = total_candidates > max_candidates

    candidate_triplets = list(
        islice(product(pool.tops, pool.bottoms, pool.shoes), max_candidates)
    )
    embedding_triplets = [
        (top.embedding, bottom.embedding, shoe.embedding)
        for top, bottom, shoe in candidate_triplets
    ]

    try:
        scores = await anyio.to_thread.run_sync(
            recommender.score_candidates_chunked,
            embedding_triplets,
            settings.recommendation_batch_size,
        )
    except RecommendationModelInitError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    scored_rows = []
    for (top, bottom, shoe), score in zip(candidate_triplets, scores):
        combo_key = build_combination_key(
            [top.garment.id, bottom.garment.id, shoe.garment.id]
        )
        scored_rows.append(((top.garment, bottom.garment, shoe.garment), score, combo_key))

    scored_rows.sort(
        key=lambda row: (
            -row[1].combined_score,
            -row[1].compatibility_score,
            -row[1].ranking_score,
            row[2],
        )
    )

    top_rows = scored_rows[:top_k]
    persisted: list[Outfit] = []
    for garments, score, _combo_key in top_rows:
        top_g, bottom_g, shoe_g = garments
        outfit = repo.upsert_scored_outfit(
            garments=garments,
            compatibility_score=score.compatibility_score,
            ranking_score=score.ranking_score,
            combined_score=score.combined_score,
            title=f"{top_g.name} · {bottom_g.name} · {shoe_g.name}",
        )
        persisted.append(outfit)

    db.commit()

    return RecommendationsListResponse(
        items=[
            _serialize_outfit(outfit, rank=idx)
            for idx, outfit in enumerate(persisted, start=1)
        ],
        total_candidates=total_candidates,
        evaluated_candidates=len(candidate_triplets),
        truncated=truncated,
        missing_categories=[],
        skipped_garment_ids=pool.skipped_garment_ids,
        generated_at=now,
    )


@router.get(
    "/recommendations",
    response_model=RecommendationsListResponse,
    summary="Retrieve persisted ranked outfit recommendations",
)
def list_recommendations(
    top_k: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> RecommendationsListResponse:
    """Return currently valid persisted ranked outfits without rerunning ML."""
    repo = OutfitRepository(db)
    pool = repo.load_candidate_pool()
    now = datetime.now(timezone.utc)

    if pool.missing_categories:
        return RecommendationsListResponse(
            items=[],
            total_candidates=0,
            evaluated_candidates=0,
            truncated=False,
            missing_categories=pool.missing_categories,
            skipped_garment_ids=pool.skipped_garment_ids,
            generated_at=now,
        )

    total_candidates = len(pool.tops) * len(pool.bottoms) * len(pool.shoes)
    outfits = repo.list_valid_ranked_outfits(top_k=top_k)

    return RecommendationsListResponse(
        items=[
            _serialize_outfit(outfit, rank=idx)
            for idx, outfit in enumerate(outfits, start=1)
        ],
        total_candidates=total_candidates,
        evaluated_candidates=len(outfits),
        truncated=False,
        missing_categories=[],
        skipped_garment_ids=pool.skipped_garment_ids,
        generated_at=now,
    )


@router.get(
    "/outfits/{outfit_id}",
    response_model=OutfitRecommendationResponse,
    summary="Retrieve an outfit by ID",
)
def get_outfit(
    outfit_id: str,
    db: Session = Depends(get_db),
) -> OutfitRecommendationResponse:
    """Retrieve a single persisted outfit and its garment items/snapshots."""
    repo = OutfitRepository(db)
    outfit = repo.get_by_id(outfit_id)
    if outfit is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Outfit '{outfit_id}' not found.",
        )
    return _serialize_outfit(outfit)
