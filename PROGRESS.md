# Progress

## Current Phase

**Phase 4.5.1–4.5.2: API Foundation & Wardrobe Integration** — Complete

## Completed Tasks (Phase 4.5.1–4.5.2)

- [x] Added `.env.example` (`NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`) and centralized typed `apiClient` (`src/services/apiClient.ts`) with `ApiError`, `AbortSignal` support, JSON/multipart handling, and safe versioned image URL resolution
- [x] Implemented typed wardrobe service (`src/services/wardrobe.ts`) for garment listing, stats, two-step ViT classification (`POST /api/v1/garments/classify` + `POST /api/v1/garments`), metadata updates (`PATCH`), image replacement (`PUT /image`), and deletion (`DELETE`)
- [x] Refactored `WardrobeContext` (`src/context/WardrobeContext.tsx`) to hydrate garments and wardrobe stats from SQLite via the FastAPI backend on startup, removing `INITIAL_WARDROBE_GARMENTS`
- [x] Connected `AddClothingModal` (`src/components/AddClothingModal.tsx`) to the live two-step ViT upload workflow with JPEG/PNG/WebP/HEIC support, HEIC browser preview fallback, stale-response cancellation, expired-upload recovery, and duplicate-submit protection
- [x] Connected `My Wardrobe` (`src/app/wardrobe/page.tsx`) and `Overview` (`src/app/page.tsx`) to live backend search, category filtering, sorting, pagination, and shared state synchronization with empty, loading, and backend-unavailable retry states
- [x] Verified `22/22` backend pytest tests, `npx tsc --noEmit`, `npm run lint`, `npm run build`, and live Playwright end-to-end integration tests against isolated SQLite + local image storage

## Completed Phases

- [x] **Phase 4.4:** Saved Outfits, Feedback & Preferences API (`/api/v1/saved-outfits`, `/api/v1/feedback`, `/api/v1/preferences`)
- [x] **Phase 4.3:** Outfit generation & ranking API (`POST /api/v1/recommendations/generate`, `GET /api/v1/recommendations`, `GET /api/v1/outfits/{id}`) with `0.00e+00` parity vs local ML pipeline
- [x] **Phase 4.2:** Garment upload, two-step ViT classification, and wardrobe CRUD API
- [x] **Phase 4.1:** FastAPI + SQLite/SQLAlchemy/Alembic foundation and `LocalImageStorage`
- [x] **Phase 3.1–3.7:** Design system extraction, all 5 Next.js routes, and Playwright browser audit
- [x] **Phase 2 & 2.1:** Modular PyTorch inference pipeline (`ml/pipelines/`) validated on 8/8 real HEIC images
- [x] **Phase 1:** Next.js App Router + TypeScript + CSS Modules + Lucide React project foundation

## Upcoming Phases

- **Phase 4.5.3–4.5.4: Recommendations, Saved Outfits, Feedback & Preferences Integration** — Replace remaining mock dependencies in `src/mocks/overview.ts` (`MOCK_FEATURED_OUTFIT`), `src/services/recommendations.ts` (`generateMockRecommendations`), and `src/mocks/savedOutfits.ts` (`INITIAL_SAVED_OUTFITS`) with live `/api/v1/recommendations`, `/api/v1/saved-outfits`, `/api/v1/feedback`, and `/api/v1/preferences` calls.
