"""SQLAlchemy repository for single-user explicit style & color preferences."""

import json

from sqlalchemy.orm import Session

from backend.app.models.preferences import UserPreferences


class PreferencesRepository:
    """Data-access layer for single-user style and color preferences."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_preferences(self) -> tuple[list[str], list[str], object]:
        row = self.db.get(UserPreferences, 1)
        if row is None:
            return [], [], None
        styles = json.loads(row.preferred_styles_json)
        colors = json.loads(row.preferred_colors_json)
        return styles, colors, row.updated_at

    def save_preferences(
        self, styles: list[str], colors: list[str]
    ) -> UserPreferences:
        # Deduplicate while preserving order
        unique_styles = list(dict.fromkeys(styles))
        unique_colors = list(dict.fromkeys(colors))

        row = self.db.get(UserPreferences, 1)
        if row is None:
            row = UserPreferences(
                id=1,
                preferred_styles_json=json.dumps(unique_styles),
                preferred_colors_json=json.dumps(unique_colors),
            )
            self.db.add(row)
        else:
            row.preferred_styles_json = json.dumps(unique_styles)
            row.preferred_colors_json = json.dumps(unique_colors)

        self.db.flush()
        return row
