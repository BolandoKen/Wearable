"""SQLAlchemy repository for garments, embeddings, and wardrobe statistics."""

import math

import numpy as np
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session, joinedload

from backend.app.models.garment import Garment, GarmentEmbedding
from backend.app.models.outfit import Outfit, OutfitItem
from backend.app.services.categories import DISPLAY_CATEGORIES


class GarmentRepository:
    """Data-access layer for garments and their cached 768-dim embeddings."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, garment_id: str) -> Garment | None:
        stmt = (
            select(Garment)
            .options(joinedload(Garment.embedding))
            .where(Garment.id == garment_id)
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def find_by_image_hash(self, image_hash: str) -> Garment | None:
        """Find the most recent wardrobe garment matching an exact SHA-256 image hash."""
        stmt = (
            select(Garment)
            .where(Garment.image_hash == image_hash)
            .order_by(desc(Garment.created_at), desc(Garment.id))
            .limit(1)
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def list_garments(
        self,
        *,
        search: str | None = None,
        category: str | None = None,
        sort: str = "recent",
        page: int = 1,
        page_size: int = 10,
    ) -> tuple[list[Garment], int, int]:
        stmt = select(Garment).options(joinedload(Garment.embedding))
        count_stmt = select(func.count(Garment.id))

        filters = []
        if category and category != "All":
            filters.append(Garment.display_category == category)

        if search and search.strip():
            term = f"%{search.strip().lower()}%"
            filters.append(
                or_(
                    func.lower(Garment.name).like(term),
                    func.lower(Garment.display_category).like(term),
                    func.lower(Garment.ml_category).like(term),
                    func.lower(func.coalesce(Garment.color, "")).like(term),
                )
            )

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = int(self.db.execute(count_stmt).scalar_one())
        total_pages = max(1, math.ceil(total / page_size))

        if sort == "oldest":
            order_clause = asc(Garment.created_at)
        elif sort == "name-asc":
            order_clause = asc(func.lower(Garment.name))
        elif sort == "name-desc":
            order_clause = desc(func.lower(Garment.name))
        else:
            order_clause = desc(Garment.created_at)

        offset = (page - 1) * page_size
        stmt = stmt.order_by(order_clause, desc(Garment.id)).offset(offset).limit(page_size)
        items = list(self.db.execute(stmt).scalars().all())
        return items, total, total_pages

    def get_stats(self) -> tuple[int, dict[str, int]]:
        stmt = select(Garment.display_category, func.count(Garment.id)).group_by(
            Garment.display_category
        )
        rows = self.db.execute(stmt).all()
        counts = {cat: 0 for cat in DISPLAY_CATEGORIES}
        total = 0
        for cat, cnt in rows:
            if cat in counts:
                counts[cat] = int(cnt)
            total += int(cnt)
        return total, counts

    def create_with_embedding(
        self,
        *,
        name: str,
        display_category: str,
        ml_category: str,
        predicted_display_category: str | None,
        predicted_ml_category: str | None,
        classification_confidence: float | None,
        color: str | None,
        image_path: str,
        image_hash: str,
        embedding: np.ndarray,
        encoder_version: str,
    ) -> Garment:
        emb_array = np.asarray(embedding, dtype=np.float32)
        if emb_array.ndim != 1 or emb_array.shape[0] != 768:
            raise ValueError(f"Expected 768-dim embedding, got shape {emb_array.shape}")

        garment = Garment(
            name=name.strip(),
            display_category=display_category,
            ml_category=ml_category,
            predicted_display_category=predicted_display_category,
            predicted_ml_category=predicted_ml_category,
            classification_confidence=classification_confidence,
            color=color.strip() if color and color.strip() else None,
            image_path=image_path,
            image_hash=image_hash,
        )
        garment.embedding = GarmentEmbedding(
            embedding_blob=emb_array.tobytes(),
            embedding_dim=768,
            dtype="float32",
            encoder_version=encoder_version,
            image_hash=image_hash,
        )
        self.db.add(garment)
        self.db.flush()
        return garment

    def invalidate_outfit_scores_for_garment(self, garment_id: str) -> None:
        """Clear cached scores on outfits referencing a modified garment."""
        outfit_ids = list(
            self.db.execute(
                select(OutfitItem.outfit_id).where(OutfitItem.garment_id == garment_id)
            )
            .scalars()
            .all()
        )
        if not outfit_ids:
            return
        outfits = list(
            self.db.execute(select(Outfit).where(Outfit.id.in_(outfit_ids)))
            .scalars()
            .all()
        )
        for outfit in outfits:
            outfit.compatibility_score = None
            outfit.ranking_score = None
            outfit.combined_score = None

    def update_metadata(
        self,
        garment: Garment,
        *,
        name: str | None = None,
        display_category: str | None = None,
        ml_category: str | None = None,
        color: str | None = None,
    ) -> Garment:
        category_changed = (
            display_category is not None
            and display_category != garment.display_category
        )
        if name is not None:
            garment.name = name.strip()
        if display_category is not None:
            garment.display_category = display_category
        if ml_category is not None:
            garment.ml_category = ml_category
        if color is not None:
            garment.color = color.strip() if color.strip() else None
        if category_changed:
            self.invalidate_outfit_scores_for_garment(garment.id)
        self.db.flush()
        return garment

    def replace_image_and_embedding(
        self,
        garment: Garment,
        *,
        image_path: str,
        image_hash: str,
        embedding: np.ndarray,
        encoder_version: str,
    ) -> Garment:
        emb_array = np.asarray(embedding, dtype=np.float32)
        if emb_array.ndim != 1 or emb_array.shape[0] != 768:
            raise ValueError(f"Expected 768-dim embedding, got shape {emb_array.shape}")

        garment.image_path = image_path
        garment.image_hash = image_hash

        if garment.embedding is None:
            garment.embedding = GarmentEmbedding(
                embedding_blob=emb_array.tobytes(),
                embedding_dim=768,
                dtype="float32",
                encoder_version=encoder_version,
                image_hash=image_hash,
            )
        else:
            garment.embedding.embedding_blob = emb_array.tobytes()
            garment.embedding.embedding_dim = 768
            garment.embedding.dtype = "float32"
            garment.embedding.encoder_version = encoder_version
            garment.embedding.image_hash = image_hash

        self.invalidate_outfit_scores_for_garment(garment.id)
        self.db.flush()
        return garment

    def delete_garment(self, garment: Garment) -> None:
        self.db.delete(garment)
        self.db.flush()
