# Wearable Backend

Local **FastAPI + SQLite + SQLAlchemy + Alembic** backend service for Wearable.

## Environment & Installation

Uses the shared repository virtual environment (`.venv/`):

```bash
source .venv/bin/activate
pip install -r ml/requirements.txt
pip install -r backend/requirements.txt
```

Copy `backend/.env.example` to `backend/.env` if you want to customize paths, CORS origins, or `WEARABLE_LOAD_ML_ON_STARTUP=true`.

## Database Migrations (Alembic)

Create or update the SQLite database (`backend/data/wearable.db`):

```bash
.venv/bin/alembic -c backend/alembic.ini upgrade head
```

## Running the API Server

```bash
.venv/bin/uvicorn backend.app.main:app --reload --port 8000
```

- Health & ML readiness: `GET /health` and `GET /api/v1/health`
- OpenAPI docs: `http://localhost:8000/docs`

## Implemented Endpoints (Phase 4.2)

### Two-Step Upload & Classification Lifecycle

1. **`POST /api/v1/garments/classify`** (`multipart/form-data`, `file`)
   - Validates size (`<= 10 MB`), MIME type (`image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`), and PIL image integrity.
   - Extracts 768-dim L2-normalized ViT-B/16 embedding and predicts category via `garment_classifier.pt` inside a worker thread (`anyio.to_thread.run_sync`).
   - Stages image + `.npy` embedding in `backend/storage/tmp/` with a server-generated `upload_id` and TTL (`1800s`), without creating a permanent DB record.
   - Returns `upload_id`, `predicted_ml_category`, `predicted_display_category`, `confidence`, `embedding_dim`, `encoder_version`, `expires_at`.
2. **`POST /api/v1/garments`** (`application/json`)
   - Accepts `upload_id`, `name`, confirmed `display_category` (allowing user correction), optional `ml_category`, and optional `color`.
   - Persists permanent image via `LocalImageStorage` and creates `garments` + `garment_embeddings` in a single transaction, cleaning up temp files on success and rolling back/deleting permanent files on failure.

### Wardrobe CRUD

- `GET /api/v1/garments` — List garments (`search`, `category`, `sort` [`recent`, `oldest`, `name-asc`, `name-desc`], `page`, `page_size`)
- `GET /api/v1/garments/stats` — Category counts (`Tops`, `Bottoms`, `Shoes`, `Outerwear`, `Accessories`)
- `GET /api/v1/garments/{garment_id}` — Retrieve single garment
- `GET /api/v1/garments/{garment_id}/image` — Serve stored garment image safely
- `PATCH /api/v1/garments/{garment_id}` — Update metadata without re-extracting ViT embeddings
- `PUT /api/v1/garments/{garment_id}/image` — Replace garment image, regenerate ViT embedding, and delete old image
- `DELETE /api/v1/garments/{garment_id}` — Delete garment + stored image while preserving `outfit_items` snapshots

## Running Backend Tests

```bash
.venv/bin/python -m pytest backend/tests -v -s
```

## Known Limitations (Phase 4.2)

- Outfit generation/ranking, saved outfits, feedback, and preferences endpoints are not implemented yet (Phase 4.3).
- Frontend remains connected to mock services until Phase 4.3+.
