"""Outfit, outfit item, saved outfit, and feedback ORM models."""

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
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_outfit_id() -> str:
    return f"outfit-{uuid.uuid4().hex[:12]}"


def build_combination_key(garment_ids: list[str]) -> str:
    """Create a stable canonical key for an outfit's garment combination."""
    return "|".join(sorted(garment_ids))


class Outfit(Base):
    """Recommended or saved outfit with separate ML component scores."""

    __tablename__ = "outfits"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=_new_outfit_id
    )
    combination_key: Mapped[str] = mapped_column(
        String(255), nullable=False, unique=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    compatibility_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    ranking_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    combined_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    items: Mapped[list["OutfitItem"]] = relationship(
        back_populates="outfit",
        cascade="all, delete-orphan",
        order_by="OutfitItem.position",
    )
    saved_entry: Mapped["SavedOutfit | None"] = relationship(
        back_populates="outfit",
        cascade="all, delete-orphan",
        uselist=False,
    )
    feedback_entry: Mapped["OutfitFeedback | None"] = relationship(
        back_populates="outfit",
        cascade="all, delete-orphan",
        uselist=False,
    )


class OutfitItem(Base):
    """Links an outfit to a garment while preserving snapshot metadata on deletion."""

    __tablename__ = "outfit_items"
    __table_args__ = (
        UniqueConstraint("outfit_id", "position", name="uq_outfit_items_position"),
        UniqueConstraint("outfit_id", "garment_id", name="uq_outfit_items_garment"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    outfit_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("outfits.id", ondelete="CASCADE"),
        nullable=False,
    )
    garment_id: Mapped[str | None] = mapped_column(
        String(64),
        ForeignKey("garments.id", ondelete="SET NULL"),
        nullable=True,
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    garment_name_snapshot: Mapped[str] = mapped_column(String(255), nullable=False)
    display_category_snapshot: Mapped[str] = mapped_column(String(32), nullable=False)
    ml_category_snapshot: Mapped[str] = mapped_column(String(32), nullable=False)

    outfit: Mapped[Outfit] = relationship(back_populates="items")


class SavedOutfit(Base):
    """User-saved outfit rotation entry (unique per outfit)."""

    __tablename__ = "saved_outfits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    outfit_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("outfits.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    saved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )

    outfit: Mapped[Outfit] = relationship(back_populates="saved_entry")


class OutfitFeedback(Base):
    """Explicit like/dislike feedback for an outfit (independent of saved_outfits)."""

    __tablename__ = "outfit_feedback"
    __table_args__ = (
        CheckConstraint(
            "feedback IN ('like', 'dislike')",
            name="valid_feedback_value",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    outfit_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("outfits.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    feedback: Mapped[str] = mapped_column(String(16), nullable=False)
    outfit_embedding_blob: Mapped[bytes | None] = mapped_column(
        LargeBinary, nullable=True
    )
    embedding_dim: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    outfit: Mapped[Outfit] = relationship(back_populates="feedback_entry")
