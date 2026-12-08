"""SQLAlchemy repository for cached embedding validation and outfit persistence."""

from dataclasses import dataclass

import numpy as np
from sqlalchemy import desc, select
from sqlalchemy.orm import Session, joinedload

from backend.app.models.garment import Garment
from backend.app.models.outfit import Outfit, OutfitItem, build_combination_key

EXPECTED_ENCODER_VERSION = "google/vit-base-patch16-224-in21k"
EXPECTED_EMBEDDING_DIM = 768
EXPECTED_DTYPE = "float32"
EXPECTED_BLOB_BYTES = EXPECTED_EMBEDDING_DIM * 4


@dataclass(frozen=True)
class ValidGarmentCandidate:
    """Garment paired with its validated 768-dim float32 embedding."""

    garment: Garment
    embedding: np.ndarray


@dataclass(frozen=True)
class CandidatePool:
    """Grouped valid garments plus missing/skipped diagnostics."""

    tops: list[ValidGarmentCandidate]
    bottoms: list[ValidGarmentCandidate]
    shoes: list[ValidGarmentCandidate]
    missing_categories: list[str]
    skipped_garment_ids: list[str]


def _extract_valid_embedding(garment: Garment) -> np.ndarray | None:
    emb = garment.embedding
    if emb is None:
        return None
    if not emb.is_valid_for(garment, EXPECTED_ENCODER_VERSION):
        return None
    if emb.embedding_dim != EXPECTED_EMBEDDING_DIM or emb.dtype != EXPECTED_DTYPE:
        return None
    if len(emb.embedding_blob) != EXPECTED_BLOB_BYTES:
        return None

    vec = np.frombuffer(emb.embedding_blob, dtype=np.float32).copy()
    if vec.shape != (EXPECTED_EMBEDDING_DIM,) or not np.isfinite(vec).all():
        return None
    return vec


class OutfitRepository:
    """Data-access layer for outfit generation, ranking persistence, and retrieval."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def load_candidate_pool(self) -> CandidatePool:
        """Retrieve garments and validate cached SQLite embeddings without running ViT."""
        stmt = (
            select(Garment)
            .options(joinedload(Garment.embedding))
            .where(Garment.display_category.in_(("Tops", "Bottoms", "Shoes")))
            .order_by(Garment.created_at, Garment.id)
        )
        garments = list(self.db.execute(stmt).scalars().all())

        tops: list[ValidGarmentCandidate] = []
        bottoms: list[ValidGarmentCandidate] = []
        shoes: list[ValidGarmentCandidate] = []
        skipped_ids: list[str] = []

        for garment in garments:
            vec = _extract_valid_embedding(garment)
            if vec is None:
                skipped_ids.append(garment.id)
                continue
            candidate = ValidGarmentCandidate(garment=garment, embedding=vec)
            if garment.display_category == "Tops":
                tops.append(candidate)
            elif garment.display_category == "Bottoms":
                bottoms.append(candidate)
            elif garment.display_category == "Shoes":
                shoes.append(candidate)

        missing_categories: list[str] = []
        if not tops:
            missing_categories.append("Tops")
        if not bottoms:
            missing_categories.append("Bottoms")
        if not shoes:
            missing_categories.append("Shoes")

        return CandidatePool(
            tops=tops,
            bottoms=bottoms,
            shoes=shoes,
            missing_categories=missing_categories,
            skipped_garment_ids=skipped_ids,
        )

    def upsert_scored_outfit(
        self,
        *,
        garments: tuple[Garment, Garment, Garment],
        compatibility_score: float,
        ranking_score: float,
        combined_score: float,
        title: str,
    ) -> Outfit:
        """Persist or update an outfit by stable combination_key without losing ID."""
        combination_key = build_combination_key([g.id for g in garments])
        stmt = (
            select(Outfit)
            .options(joinedload(Outfit.items))
            .where(Outfit.combination_key == combination_key)
        )
        existing = self.db.execute(stmt).unique().scalar_one_or_none()

        if existing is not None:
            existing.compatibility_score = compatibility_score
            existing.ranking_score = ranking_score
            existing.combined_score = combined_score

            items_by_pos = {item.position: item for item in existing.items}
            for pos, garment in enumerate(garments):
                item = items_by_pos.get(pos)
                if item is not None:
                    item.garment_id = garment.id
                    item.garment_name_snapshot = garment.name
                    item.display_category_snapshot = garment.display_category
                    item.ml_category_snapshot = garment.ml_category
            self.db.flush()
            return existing

        outfit = Outfit(
            combination_key=combination_key,
            title=title,
            compatibility_score=compatibility_score,
            ranking_score=ranking_score,
            combined_score=combined_score,
            items=[
                OutfitItem(
                    garment_id=garment.id,
                    position=pos,
                    garment_name_snapshot=garment.name,
                    display_category_snapshot=garment.display_category,
                    ml_category_snapshot=garment.ml_category,
                )
                for pos, garment in enumerate(garments)
            ],
        )
        self.db.add(outfit)
        self.db.flush()
        return outfit

    def list_valid_ranked_outfits(self, top_k: int | None = 10) -> list[Outfit]:
        """Return persisted outfits with valid garments and non-stale scores."""
        stale_subq = (
            select(OutfitItem.outfit_id)
            .where(OutfitItem.garment_id.is_(None))
            .scalar_subquery()
        )
        stmt = (
            select(Outfit)
            .options(joinedload(Outfit.items))
            .where(
                Outfit.combined_score.is_not(None),
                Outfit.id.not_in(stale_subq),
            )
            .order_by(
                desc(Outfit.combined_score),
                desc(Outfit.compatibility_score),
                desc(Outfit.ranking_score),
                Outfit.combination_key,
            )
        )
        if top_k is not None:
            stmt = stmt.limit(top_k)
        return list(self.db.execute(stmt).unique().scalars().all())

    def load_garment_embeddings_for_outfits(
        self, outfits: list[Outfit]
    ) -> dict[str, np.ndarray]:
        """Batch-load validated garment embeddings referenced by a list of outfits."""
        garment_ids = {
            item.garment_id
            for outfit in outfits
            for item in outfit.items
            if item.garment_id is not None
        }
        if not garment_ids:
            return {}

        garments = list(
            self.db.execute(
                select(Garment)
                .options(joinedload(Garment.embedding))
                .where(Garment.id.in_(garment_ids))
            )
            .scalars()
            .all()
        )
        result: dict[str, np.ndarray] = {}
        for garment in garments:
            vec = _extract_valid_embedding(garment)
            if vec is not None:
                result[garment.id] = vec
        return result

    def get_by_id(self, outfit_id: str) -> Outfit | None:
        stmt = (
            select(Outfit)
            .options(joinedload(Outfit.items))
            .where(Outfit.id == outfit_id)
        )
        return self.db.execute(stmt).unique().scalar_one_or_none()
