"""SQLAlchemy repository for persistent outfit feedback and preference memory."""

import numpy as np
from sqlalchemy import delete, desc, select
from sqlalchemy.orm import Session, joinedload

from backend.app.models.garment import Garment
from backend.app.models.outfit import Outfit, OutfitFeedback
from backend.app.repositories.outfit_repository import (
    EXPECTED_BLOB_BYTES,
    EXPECTED_EMBEDDING_DIM,
    _extract_valid_embedding,
)
from backend.app.repositories.saved_outfit_repository import OutfitNotFoundError
from backend.app.services.preference_memory import (
    PREFERENCE_EMBEDDING_DIM,
    compute_outfit_embedding,
    derive_preference_profile,
)


def _decode_embedding_blob(blob: bytes | None, dim: int | None) -> np.ndarray | None:
    if blob is None or dim != EXPECTED_EMBEDDING_DIM or len(blob) != EXPECTED_BLOB_BYTES:
        return None
    vec = np.frombuffer(blob, dtype="<f4").copy()
    if vec.shape != (EXPECTED_EMBEDDING_DIM,) or not np.isfinite(vec).all():
        return None
    return vec


class FeedbackRepository:
    """Data-access layer for like/dislike feedback independent of saved_outfits."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def _compute_outfit_embedding_from_db(self, outfit: Outfit) -> np.ndarray | None:
        garment_ids = [item.garment_id for item in outfit.items if item.garment_id]
        if len(garment_ids) != len(outfit.items) or not garment_ids:
            return None

        garments = list(
            self.db.execute(
                select(Garment)
                .options(joinedload(Garment.embedding))
                .where(Garment.id.in_(garment_ids))
            )
            .scalars()
            .all()
        )
        garment_map = {g.id: g for g in garments}

        vectors: list[np.ndarray] = []
        for item in sorted(outfit.items, key=lambda x: x.position):
            if not item.garment_id:
                return None
            garment = garment_map.get(item.garment_id)
            if garment is None:
                return None
            vec = _extract_valid_embedding(garment)
            if vec is None:
                return None
            vectors.append(vec)

        return compute_outfit_embedding(vectors)

    def upsert_feedback(self, outfit_id: str, feedback: str) -> OutfitFeedback:
        outfit = (
            self.db.execute(
                select(Outfit)
                .options(joinedload(Outfit.items))
                .where(Outfit.id == outfit_id)
            )
            .unique()
            .scalar_one_or_none()
        )
        if outfit is None:
            raise OutfitNotFoundError(f"Outfit '{outfit_id}' not found.")

        computed_emb = self._compute_outfit_embedding_from_db(outfit)
        emb_blob = (
            computed_emb.astype("<f4").tobytes() if computed_emb is not None else None
        )
        emb_dim = PREFERENCE_EMBEDDING_DIM if emb_blob is not None else None

        existing = self.db.execute(
            select(OutfitFeedback).where(OutfitFeedback.outfit_id == outfit_id)
        ).scalar_one_or_none()

        if existing is not None:
            existing.feedback = feedback
            if emb_blob is not None:
                existing.outfit_embedding_blob = emb_blob
                existing.embedding_dim = emb_dim
            self.db.flush()
            return existing

        entry = OutfitFeedback(
            outfit_id=outfit_id,
            feedback=feedback,
            outfit_embedding_blob=emb_blob,
            embedding_dim=emb_dim,
        )
        self.db.add(entry)
        self.db.flush()
        return entry

    def delete_feedback(self, outfit_id: str) -> None:
        outfit = self.db.get(Outfit, outfit_id)
        if outfit is None:
            raise OutfitNotFoundError(f"Outfit '{outfit_id}' not found.")

        existing = self.db.execute(
            select(OutfitFeedback).where(OutfitFeedback.outfit_id == outfit_id)
        ).scalar_one_or_none()
        if existing is not None:
            self.db.delete(existing)
            self.db.flush()

    def list_all(self) -> list[OutfitFeedback]:
        stmt = select(OutfitFeedback).order_by(desc(OutfitFeedback.updated_at))
        return list(self.db.execute(stmt).scalars().all())

    def list_liked_outfits(self) -> list[OutfitFeedback]:
        stmt = (
            select(OutfitFeedback)
            .options(joinedload(OutfitFeedback.outfit).joinedload(Outfit.items))
            .where(OutfitFeedback.feedback == "like")
            .order_by(desc(OutfitFeedback.updated_at), desc(OutfitFeedback.id))
        )
        return list(self.db.execute(stmt).unique().scalars().all())

    def list_feedback_combination_keys(self) -> set[str]:
        """Return canonical combination keys for all outfits with like/dislike feedback."""
        stmt = (
            select(Outfit.combination_key)
            .join(OutfitFeedback, OutfitFeedback.outfit_id == Outfit.id)
        )
        return set(self.db.execute(stmt).scalars().all())

    def compute_preference_profile(self) -> np.ndarray:
        """Derive the 768-dim preference profile from persisted feedback rows."""
        stmt = (
            select(OutfitFeedback)
            .options(joinedload(OutfitFeedback.outfit).joinedload(Outfit.items))
            .order_by(OutfitFeedback.id)
        )
        entries = list(self.db.execute(stmt).unique().scalars().all())

        parsed: list[tuple[str, np.ndarray]] = []
        for entry in entries:
            emb = _decode_embedding_blob(
                entry.outfit_embedding_blob, entry.embedding_dim
            )
            if emb is None and entry.outfit is not None:
                emb = self._compute_outfit_embedding_from_db(entry.outfit)
            if emb is not None:
                parsed.append((entry.feedback, emb))

        return derive_preference_profile(parsed, dim=PREFERENCE_EMBEDDING_DIM)

    def reset_all(self) -> int:
        result = self.db.execute(delete(OutfitFeedback))
        self.db.flush()
        return int(result.rowcount or 0)
