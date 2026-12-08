"""Garment and visual embedding ORM models."""

from datetime import datetime, timezone
import uuid

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.base import Base

ML_CATEGORY_VALUES = (
    "'accessories','all-body','bags','bottoms','hats',"
    "'jewellery','outerwear','scarves','shoes','sunglasses','tops'"
)
DISPLAY_CATEGORY_VALUES = "'Tops','Bottoms','Shoes','Outerwear','Accessories'"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_garment_id() -> str:
    return f"garment-{uuid.uuid4().hex[:12]}"


class Garment(Base):
    """Wardrobe garment item with both UI display and ML model categories."""

    __tablename__ = "garments"
    __table_args__ = (
        CheckConstraint(
            f"display_category IN ({DISPLAY_CATEGORY_VALUES})",
            name="valid_display_category",
        ),
        CheckConstraint(
            f"ml_category IN ({ML_CATEGORY_VALUES})",
            name="valid_ml_category",
        ),
    )

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=_new_garment_id
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    display_category: Mapped[str] = mapped_column(String(32), nullable=False)
    ml_category: Mapped[str] = mapped_column(String(32), nullable=False)
    predicted_display_category: Mapped[str | None] = mapped_column(
        String(32), nullable=True
    )
    predicted_ml_category: Mapped[str | None] = mapped_column(
        String(32), nullable=True
    )
    classification_confidence: Mapped[float | None] = mapped_column(
        Float, nullable=True
    )
    color: Mapped[str | None] = mapped_column(String(64), nullable=True)
    image_path: Mapped[str] = mapped_column(String(512), nullable=False)
    image_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    embedding: Mapped["GarmentEmbedding | None"] = relationship(
        back_populates="garment",
        cascade="all, delete-orphan",
        uselist=False,
    )


class GarmentEmbedding(Base):
    """Cached 768-dim float32 ViT-B/16 embedding tied to image_hash and encoder_version."""

    __tablename__ = "garment_embeddings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    garment_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("garments.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    embedding_blob: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    embedding_dim: Mapped[int] = mapped_column(Integer, default=768, nullable=False)
    dtype: Mapped[str] = mapped_column(String(16), default="float32", nullable=False)
    encoder_version: Mapped[str] = mapped_column(
        String(128),
        default="google/vit-base-patch16-224-in21k",
        nullable=False,
    )
    image_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    garment: Mapped[Garment] = relationship(back_populates="embedding")

    def is_valid_for(self, garment: Garment, encoder_version: str) -> bool:
        """Return True only if embedding matches current image bytes and encoder."""
        return (
            self.image_hash == garment.image_hash
            and self.encoder_version == encoder_version
        )
