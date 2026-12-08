# Wearable Backend

Local **FastAPI + SQLite + SQLAlchemy + Alembic** backend service for Wearable.

## Environment & Installation

Uses the shared repository virtual environment (`.venv/`):

```bash
source .venv/bin/activate
pip install -r ml/requirements.txt
pip install -r backend/requirements.txt
```

Copy `backend/.env.example` to `backend/.env` to customize paths, CORS origins, `WEARABLE_LOAD_ML_ON_STARTUP=true`, `WEARABLE_MAX_RECOMMENDATION_CANDIDATES` (default `5000`), or `WEARABLE_RECOMMENDATION_BATCH_SIZE` (default `256`).

## Database Migrations (Alembic)

```bash
.venv/bin/alembic -c backend/alembic.ini upgrade head
```

## Running the API Server

```bash
.venv/bin/uvicorn backend.app.main:app --reload --port 8000
```

- Health & ML readiness: `GET /health` and `GET /api/v1/health` (`ml_classifier_status`, `ml_recommender_status`, device info)
- OpenAPI docs: `http://localhost:8000/docs`

## Implemented Endpoints

### Garment Classification & Wardrobe CRUD (`/api/v1/garments`)

1. **`POST /api/v1/garments/classify`** (`multipart/form-data`, `file`) — Validates size (`<= 10 MB`), MIME (`JPEG`, `PNG`, `WebP`, `HEIC`), and PIL integrity; extracts 768-dim ViT-B/16 embedding; predicts category; stages image + `.npy` embedding in `backend/storage/tmp/` (`upload_id`, `1800s` TTL).
2. **`POST /api/v1/garments`** (`application/json`) — Confirms user-supplied name/category (allowing correction), persists image via `LocalImageStorage`, stores `garments` + `garment_embeddings` in one transaction, and cleans up temp files.
3. **`GET /api/v1/garments`** — List garments (`search`, `category`, `sort`, `page`, `page_size`).
4. **`GET /api/v1/garments/stats`** — Category counts (`Tops`, `Bottoms`, `Shoes`, `Outerwear`, `Accessories`).
5. **`GET /api/v1/garments/{garment_id}`** / **`GET /api/v1/garments/{garment_id}/image`**
6. **`PATCH /api/v1/garments/{garment_id}`** — Metadata update without re-running ViT (invalidates outfit scores if `display_category` changes).
7. **`PUT /api/v1/garments/{garment_id}/image`** — Replaces image, regenerates ViT embedding, invalidates affected outfit scores, and removes old image.
8. **`DELETE /api/v1/garments/{garment_id}`** — Deletes garment + image while preserving `outfit_items` snapshots.

### Outfit Generation & Ranking (`/api/v1/recommendations`, `/api/v1/outfits`)

1. **`POST /api/v1/recommendations/generate`** (`{ "top_k": 10 }`)
   - Reads cached 768-dim `float32` embeddings from SQLite (validates dim, dtype, `image_hash`, `encoder_version`, finiteness; never re-runs ViT).
   - Generates `(Tops, Bottoms, Shoes)` combinations up to `WEARABLE_MAX_RECOMMENDATION_CANDIDATES` (`5000`), scores in chunks (`batch_size=256`) via `baseline_compatibility_model.pt` and `outfit_ranking_model.pt`:
     `combined_score = 0.6 * sigmoid(compat_logit) + 0.4 * sigmoid(rank_logit)`.
   - Sorts descending with deterministic tie-breaking and upserts into `outfits` / `outfit_items` by `combination_key` (preserving stable outfit IDs, `saved_outfits`, and `outfit_feedback`).
   - Returns structured empty results with `missing_categories` when any required category is absent.
2. **`GET /api/v1/recommendations`** (`?top_k=10`) — Returns valid persisted ranked outfits (excluding outfits with deleted garments or invalidated scores).
3. **`GET /api/v1/outfits/{outfit_id}`** — Returns outfit details and garment items (marking deleted garments with `removed_from_wardrobe: true`).

### Saved Outfits, Feedback & Preferences

- **`/api/v1/saved-outfits`**: `GET` (sort/paginate), `GET /count`, `POST` (`409` on duplicate), `DELETE /{outfit_id}`
- **`/api/v1/feedback`**: `GET`, `GET /liked`, `POST`, `PUT /{outfit_id}`, `DELETE /{outfit_id}`, `DELETE` (reset all feedback preserving garments, saved outfits, and preferences)
- **`/api/v1/preferences`**: `GET` (empty defaults `[]`/`[]`), `PUT` (validated & deduplicated styles/colors)

See [docs/API_CONTRACTS.md](../docs/API_CONTRACTS.md) for complete request/response schemas.

## Running Backend Tests

```bash
.venv/bin/python -m pytest backend/tests -v -s
```

## Known Limitations (Phase 4.4)

- Frontend remains connected to mock services until Phase 4.5 integration.
- Persisted feedback and explicit preferences do not alter ML recommendation scores (`0.6 * compat + 0.4 * rank`).
