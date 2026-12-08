# Progress

## Current Phase

**Phase 4.5: Frontend–Backend Integration** — Complete

## Completed Tasks (Phase 4.5)

- [x] Added `.env.example` (`NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`) and centralized typed `apiClient` (`src/services/apiClient.ts`) with `ApiError` normalization, `AbortSignal` cancellation, JSON/multipart handling, and safe/versioned image URL resolution
- [x] Implemented typed API services for all domains: `wardrobe.ts`, `recommendations.ts`, `savedOutfits.ts`, `feedback.ts`, and `preferences.ts`, plus `src/constants/user.ts` replacing runtime mock imports
- [x] Refactored `WardrobeContext` (`src/context/WardrobeContext.tsx`) to hydrate garments, wardrobe stats, ML-generated recommendations, saved outfits, feedback/liked outfits, and explicit preferences from SQLite via FastAPI on startup
- [x] Connected `AddClothingModal`, `My Wardrobe`, and `Overview` to live two-step ViT classification (`POST /api/v1/garments/classify` + `POST /api/v1/garments`), metadata editing (`PATCH`), image replacement (`PUT /image`), deletion (`DELETE`), and backend search/filter/sort/pagination
- [x] Connected `Overview` and `Recommendations` to live ML-ranked outfits (`GET /api/v1/recommendations`, `POST /api/v1/recommendations/generate`) using real compatibility + ranking scores with zero fabricated explanations or mock fallbacks
- [x] Connected `Saved Outfits` and `Preferences` to persistent endpoints (`/api/v1/saved-outfits`, `/api/v1/feedback`, `/api/v1/preferences`) with empty, loading, error, and retry states
- [x] Verified `22/22` backend pytest tests, `npx tsc --noEmit`, `npm run lint`, `npm run build`, and full end-to-end Playwright integration tests across all 5 routes against an isolated SQLite DB and storage directory
- [x] **Manual Testing Fixes:** Added backend HEIC/HEIF → JPEG conversion + startup `repair_existing_heic_garments` migration, disabled dropzone after image selection with stale metadata/classification reset on replace/remove, added `GarmentImage` `onError` fallback across all pages, removed redundant outfit descriptions with long-title wrapping, and renamed compatibility labels to `Match score` / `How it scored` (`23/23` pytest + Playwright verification passed)

## Completed Phases

- [x] **Phase 4.4:** Saved Outfits, Feedback & Preferences API (`/api/v1/saved-outfits`, `/api/v1/feedback`, `/api/v1/preferences`)
- [x] **Phase 4.3:** Outfit generation & ranking API (`POST /api/v1/recommendations/generate`, `GET /api/v1/recommendations`, `GET /api/v1/outfits/{id}`) with `0.00e+00` parity vs local ML pipeline
- [x] **Phase 4.2:** Garment upload, two-step ViT classification, and wardrobe CRUD API
- [x] **Phase 4.1:** FastAPI + SQLite/SQLAlchemy/Alembic foundation and `LocalImageStorage`
- [x] **Phase 3.1–3.7:** Design system extraction, all 5 Next.js routes, and Playwright browser audit
- [x] **Phase 2 & 2.1:** Modular PyTorch inference pipeline (`ml/pipelines/`) validated on 8/8 real HEIC images
- [x] **Phase 1:** Next.js App Router + TypeScript + CSS Modules + Lucide React project foundation

## Known Limitations

- Single-user local application (`LOCAL_USER_PROFILE` in `src/constants/user.ts`); authentication and multi-user accounts are outside current scope.
- Explicit preferences and like/dislike feedback are persisted in SQLite and do not alter ML compatibility/ranking scores (`0.6 * compatibility_score + 0.4 * ranking_score`).
- `src/mocks/` files remain in the repository for reference only and are no longer imported by any runtime route or context.
