"""SQLAlchemy repository for saved outfits."""

from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session, joinedload

from backend.app.models.outfit import Outfit, SavedOutfit


class OutfitNotFoundError(LookupError):
    """Raised when referencing an outfit ID that does not exist."""


class DuplicateSavedOutfitError(ValueError):
    """Raised when attempting to save an outfit that is already saved."""


class SavedOutfitNotFoundError(LookupError):
    """Raised when removing a saved outfit that is not currently saved."""


class SavedOutfitRepository:
    """Data-access layer for user-saved outfits."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def count_saved(self) -> int:
        return int(self.db.execute(select(func.count(SavedOutfit.id))).scalar_one())

    def list_saved_combination_keys(self) -> set[str]:
        """Return canonical combination keys for all saved outfits."""
        stmt = (
            select(Outfit.combination_key)
            .join(SavedOutfit, SavedOutfit.outfit_id == Outfit.id)
        )
        return set(self.db.execute(stmt).scalars().all())

    def list_saved(
        self,
        *,
        sort: str = "recent",
        offset: int = 0,
        limit: int = 6,
    ) -> tuple[list[SavedOutfit], int]:
        total = self.count_saved()

        stmt = (
            select(SavedOutfit)
            .join(SavedOutfit.outfit)
            .options(joinedload(SavedOutfit.outfit).joinedload(Outfit.items))
        )

        if sort == "oldest":
            stmt = stmt.order_by(asc(SavedOutfit.saved_at), asc(SavedOutfit.id))
        elif sort == "name-asc":
            stmt = stmt.order_by(asc(func.lower(Outfit.title)), desc(SavedOutfit.saved_at))
        else:
            stmt = stmt.order_by(desc(SavedOutfit.saved_at), desc(SavedOutfit.id))

        stmt = stmt.offset(offset).limit(limit)
        items = list(self.db.execute(stmt).unique().scalars().all())
        return items, total

    def save_outfit(self, outfit_id: str) -> SavedOutfit:
        outfit = self.db.get(Outfit, outfit_id)
        if outfit is None:
            raise OutfitNotFoundError(f"Outfit '{outfit_id}' not found.")

        existing = self.db.execute(
            select(SavedOutfit).where(SavedOutfit.outfit_id == outfit_id)
        ).scalar_one_or_none()
        if existing is not None:
            raise DuplicateSavedOutfitError(
                f"Outfit '{outfit_id}' is already saved."
            )

        saved = SavedOutfit(outfit_id=outfit_id)
        self.db.add(saved)
        self.db.flush()

        stmt = (
            select(SavedOutfit)
            .options(joinedload(SavedOutfit.outfit).joinedload(Outfit.items))
            .where(SavedOutfit.id == saved.id)
        )
        return self.db.execute(stmt).unique().scalar_one()

    def remove_saved(self, outfit_id: str) -> None:
        saved = self.db.execute(
            select(SavedOutfit).where(SavedOutfit.outfit_id == outfit_id)
        ).scalar_one_or_none()
        if saved is None:
            raise SavedOutfitNotFoundError(
                f"Saved outfit '{outfit_id}' not found."
            )
        self.db.delete(saved)
        self.db.flush()
