"""SQLAlchemy repository for persistent outfit feedback."""

from sqlalchemy import delete, desc, select
from sqlalchemy.orm import Session, joinedload

from backend.app.models.outfit import Outfit, OutfitFeedback
from backend.app.repositories.saved_outfit_repository import OutfitNotFoundError


class FeedbackRepository:
    """Data-access layer for like/dislike feedback independent of saved_outfits."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def upsert_feedback(self, outfit_id: str, feedback: str) -> OutfitFeedback:
        outfit = self.db.get(Outfit, outfit_id)
        if outfit is None:
            raise OutfitNotFoundError(f"Outfit '{outfit_id}' not found.")

        existing = self.db.execute(
            select(OutfitFeedback).where(OutfitFeedback.outfit_id == outfit_id)
        ).scalar_one_or_none()

        if existing is not None:
            existing.feedback = feedback
            self.db.flush()
            return existing

        entry = OutfitFeedback(outfit_id=outfit_id, feedback=feedback)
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

    def reset_all(self) -> int:
        result = self.db.execute(delete(OutfitFeedback))
        self.db.flush()
        return int(result.rowcount or 0)
