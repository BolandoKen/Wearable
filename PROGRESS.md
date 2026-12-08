# Progress

## Current Phase

**Phase 4.2: Garment Upload, Classification & Wardrobe API** — Complete

## Completed Tasks (Phase 4.2)

- [x] Added `predicted_display_category` and `predicted_ml_category` columns to `garments` via Alembic migration `57894e02a7a6_add_predicted_categories_to_garments.py`
- [x] Implemented `GarmentInferenceService` (`backend/app/services/ml_classifier.py`) wrapping `ViTFeatureExtractor` + `GarmentClassifier` once per process (without loading compatibility/ranking models), running inference in worker threads (`anyio.to_thread.run_sync`) and reporting readiness via `/health` and `/api/v1/health`
- [x] Implemented `TempUploadStore` (`backend/app/services/temp_uploads.py`) for two-step upload staging (`POST /api/v1/garments/classify` → `POST /api/v1/garments`) with server-generated IDs, TTL expiration, cached `.npy` embedding reuse, and automatic cleanup
- [x] Implemented `GarmentRepository` and `/api/v1/garments` CRUD endpoints (`classify`, `create`, `list` with search/filter/sort/pagination, `stats`, `get`, `image` serving, metadata-only `PATCH`, image-replacement `PUT /image` with embedding invalidation, and safe `DELETE`)
- [x] Verified `16/16` backend tests passing (`test_database.py`, `test_health.py`, `test_storage.py`, `test_garments_api.py`, and `test_ml_integration.py` against real HEIC images in `ml/test_images/`)
- [x] Updated `backend/README.md`, `docs/DATABASE_SCHEMA.md`, `ARCHITECTURE.md`, and `.gitignore`

## Completed Phases

- [x] **Phase 4.1:** FastAPI + SQLite/SQLAlchemy/Alembic foundation and `LocalImageStorage`
- [x] **Phase 3.1–3.7:** Design system extraction, all 5 Next.js routes, and Playwright browser audit
- [x] **Phase 2 & 2.1:** Modular PyTorch inference pipeline (`ml/pipelines/`) validated on 8/8 real HEIC images
- [x] **Phase 1:** Next.js App Router + TypeScript + CSS Modules + Lucide React project foundation

## Upcoming Phases

- **Phase 4.3:** Outfit generation/ranking, saved outfits, feedback, preferences endpoints, and frontend API integration
