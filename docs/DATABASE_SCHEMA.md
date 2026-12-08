# Wearable Database Schema (Phase 4.1)

SQLite database managed by **SQLAlchemy 2.0** and **Alembic** (`backend/alembic/`), with `PRAGMA foreign_keys=ON` enforced on every connection.

## Entity-Relationship Diagram

```mermaid
erDiagram
    garments ||--o| garment_embeddings : "has cached vector"
    outfits ||--|{ outfit_items : "contains"
    garments ||--o{ outfit_items : "referenced by (SET NULL)"
    outfits ||--o| saved_outfits : "saved in"
    outfits ||--o| outfit_feedback : "receives"

    garments {
        string id PK
        string name
        string display_category
        string ml_category
        string predicted_display_category
        string predicted_ml_category
        float classification_confidence
        string color
        string image_path
        string image_hash
        datetime created_at
        datetime updated_at
    }

    garment_embeddings {
        int id PK
        string garment_id FK
        bytes embedding_blob
        int embedding_dim
        string dtype
        string encoder_version
        string image_hash
        datetime created_at
        datetime updated_at
    }

    outfits {
        string id PK
        string combination_key UK
        string title
        text description
        float compatibility_score
        float ranking_score
        float combined_score
        datetime created_at
        datetime updated_at
    }

    outfit_items {
        int id PK
        string outfit_id FK
        string garment_id FK
        int position
        string garment_name_snapshot
        string display_category_snapshot
        string ml_category_snapshot
    }

    saved_outfits {
        int id PK
        string outfit_id FK
        datetime saved_at
    }

    outfit_feedback {
        int id PK
        string outfit_id FK
        string feedback
        datetime created_at
        datetime updated_at
    }

    user_preferences {
        int id PK
        text preferred_styles_json
        text preferred_colors_json
        datetime updated_at
    }
```

## Key Schema Decisions

1. **Dual Category Preservation (`display_category` + `ml_category`):**
   - `garments.ml_category` enforces the exact 11 classes from `ml/models/category_names.json`, while `garments.display_category` enforces the 5 UI categories (`Tops`, `Bottoms`, `Shoes`, `Outerwear`, `Accessories`).
2. **Binary Embedding Storage & Invalidation (`garment_embeddings`):**
   - Stores 768-dim `float32` vectors as 3072-byte `LargeBinary` blobs alongside `dtype="float32"`, `encoder_version="google/vit-base-patch16-224-in21k"`, and `image_hash` (SHA-256).
   - `GarmentEmbedding.is_valid_for(garment, encoder_version)` invalidates cached embeddings whenever `garments.image_hash` or `encoder_version` changes.
3. **Stable Outfit Identity (`outfits.combination_key`):**
   - `combination_key` stores sorted garment IDs (`build_combination_key`) with a unique constraint so identical combinations map to a single canonical `Outfit` record across recommendation regenerations.
4. **Separate ML Scores (`compatibility_score`, `ranking_score`, `combined_score`):**
   - Preserves raw sigmoid compatibility, Fill-in-the-Blank ranking, and combined (`0.6 * compat + 0.4 * rank`) scores independently.
5. **Safe Garment Deletion (`ON DELETE SET NULL` + Snapshots):**
   - `outfit_items.garment_id` uses `ON DELETE SET NULL` while `garment_name_snapshot`, `display_category_snapshot`, and `ml_category_snapshot` remain intact, preventing broken references in `saved_outfits` or `outfit_feedback`.
6. **Duplicate Save Prevention & Independent Preferences:**
   - `saved_outfits.outfit_id` is unique; `outfit_feedback` is independent of `saved_outfits` and `user_preferences`.

## Local Image Storage Structure

- Root directory: `WEARABLE_IMAGE_STORAGE_DIR` (defaults to `backend/storage/images/`).
- Files are saved with UUID hex filenames (`<uuid>.<ext>`) and stored in `garments.image_path` as relative paths.
- `LocalImageStorage.resolve_safe_path` blocks absolute paths and `..` traversal attempts.

## Upcoming API Implementation Plan (Phase 4.2+)

- **Phase 4.2:** Garment upload, ViT feature extraction & classification (`POST /api/v1/garments/classify`, `POST /api/v1/garments`, `GET/PATCH/DELETE /api/v1/garments`) + static/safe image serving.
- **Phase 4.3:** Outfit generation & ranking (`POST /api/v1/recommendations/generate`), saved outfits CRUD, feedback endpoints, and frontend API integration.
