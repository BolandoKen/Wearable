# Progress

## Current Phase

**Phase 4.6: Adaptive Preference Memory** — Complete

## Completed Tasks (Phase 4.6)

- [x] Added feedback-time 768-dim outfit embedding persistence (`outfit_embedding_blob`, `embedding_dim`) to `OutfitFeedback` via Alembic migration `6644a1f0d9fa` for exact feedback reversal and deleted-garment retention
- [x] Implemented `preference_memory.py` matching `Adaptive_Wardrobe_ViT_revised.ipynb` (Phase 8, Cells 188–202): L2-normalized mean outfit embeddings, learning rate `0.2`, cosine similarity against derived 768-dim profile, and personalization weight `0.3`
- [x] Integrated adaptive preference personalization into `POST /api/v1/recommendations/generate` (before `top_k` selection) and `GET /api/v1/recommendations`, preserving `base_score`, `preference_score`, and unbounded `personalized_score` separately
- [x] **Discovery Filtering:** Excluded exact outfit combinations with existing `like`/`dislike` feedback before `top_k` selection while retaining their feedback-time embeddings in preference memory, added graceful exhausted-combinations states on `Recommendations` and `Overview` (`excluded_feedback_count`), and verified feedback reset restores excluded combinations (`26/26` pytest + Playwright E2E passed)
- [x] Updated frontend score displays (`Match score` for bounded base ML `%`, decimal `Personalized rank score` when active, and `How it scored` explanations) and removed unsupported style/color preference controls from `/preferences` without deleting database records
- [x] Reproduced the notebook Phase 8 experiment (`12/18` = **66.67%** ranking change rate, Rank 3 → Rank 9 on disliked outfit) and verified `25/25` pytest tests, `npx tsc --noEmit`, `npm run lint`, `npm run build`, and Playwright E2E integration tests

## Completed Phases

- [x] **Phase 4.5:** Frontend–Backend Integration across all 5 Next.js routes + manual testing fixes (HEIC → JPEG conversion, dropzone UX, image fallbacks, wrapping, label updates)
- [x] **Phase 4.4:** Saved Outfits, Feedback & Preferences API (`/api/v1/saved-outfits`, `/api/v1/feedback`, `/api/v1/preferences`)
- [x] **Phase 4.3:** Outfit generation & ranking API (`POST /api/v1/recommendations/generate`, `GET /api/v1/recommendations`, `GET /api/v1/outfits/{id}`) with `0.00e+00` parity vs local ML pipeline
- [x] **Phase 4.2:** Garment upload, two-step ViT classification, and wardrobe CRUD API
- [x] **Phase 4.1:** FastAPI + SQLite/SQLAlchemy/Alembic foundation and `LocalImageStorage`
- [x] **Phase 3.1–3.7:** Design system extraction, all 5 Next.js routes, and Playwright browser audit
- [x] **Phase 2 & 2.1:** Modular PyTorch inference pipeline (`ml/pipelines/`) validated on 8/8 real HEIC images
- [x] **Phase 1:** Next.js App Router + TypeScript + CSS Modules + Lucide React project foundation

## Known Limitations

- Single-user local application (`LOCAL_USER_PROFILE` in `src/constants/user.ts`); authentication and multi-user accounts are outside current scope.
- `user_preferences` (`/api/v1/preferences`) remains in SQLite/API for backward compatibility, while the UI exposes only feedback-driven preference memory (`Previously liked` and `Reset learned preferences`).
- `src/mocks/` files remain in the repository for reference only and are no longer imported by any runtime route or context.
