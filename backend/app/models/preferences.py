"""User style and color preferences ORM model (separate from feedback)."""

from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserPreferences(Base):
    """Single-user explicit style and color preferences."""

    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    preferred_styles_json: Mapped[str] = mapped_column(
        Text, nullable=False, default="[]"
    )
    preferred_colors_json: Mapped[str] = mapped_column(
        Text, nullable=False, default="[]"
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )
