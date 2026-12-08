# Frontend Audit Report (Phase 3.7)

## 1. Architecture & Code Audit

### Findings & Fixes Applied

1. **Removed Unused Dead Exports:**
   - Removed unused `MOCK_SAVED_OUTFIT_PREVIEW` from `src/mocks/overview.ts` and unused `SavedOutfitSummary` from `src/types/wardrobe.ts` (superseded by live `savedOutfits` state in `SavedOutfitPreview.tsx`).
2. **Centralized Repeated CSS Colors into Tokens:**
   - Added `--color-brand-olive-grey-hover` (`#33291f`), `--color-text-danger` (`#8c2d2d`), and `--color-border-placeholder-cross` (`#d4d4d4`) to `src/styles/tokens.css` and replaced hardcoded hex values across CSS Modules (`Button.module.css`, `GarmentImage.module.css`, `GarmentCard.module.css`, `AddClothingModal.module.css`, `SavedOutfitsEmptyState.module.css`, `wardrobe/page.module.css`, `preferences/page.module.css`).
3. **Overview Featured Outfit Live Garment Sync:**
   - Updated `src/app/page.tsx` to resolve `MOCK_FEATURED_OUTFIT` garments against live `garments` from `WardrobeContext`, matching the graceful fallback pattern used in `savedOutfits` and `likedOutfits`.
4. **Stale Recommendation Result Fix:**
   - Removed redundant `generatedResult` override state in `src/app/recommendations/page.tsx` so recommendations always recompute from live `garments` when wardrobe items are added or removed.

---

## 2. Automated Browser Verification (Headless Chromium via Playwright)

Verified against `http://localhost:3000` using the cached Chromium headless shell (`chromium_headless_shell-1234`, `mac-arm64`) with zero console errors and zero uncaught page errors:

### Viewport & Overflow Matrix

| Viewport | `/` | `/wardrobe` | `/recommendations` | `/saved-outfits` | `/preferences` | Nav Mode |
| --- | --- | --- | --- | --- | --- | --- |
| `390×844` | No overflow | No overflow | No overflow | No overflow | No overflow | Mobile header + bottom nav |
| `768×1024` | No overflow | No overflow | No overflow | No overflow | No overflow | Mobile header + bottom nav |
| `900×900` | No overflow | No overflow | No overflow | No overflow | No overflow | Mobile header + bottom nav |
| `1024×768` | No overflow | No overflow | No overflow | No overflow | No overflow | Sticky desktop sidebar |
| `1440×900` | No overflow | No overflow | No overflow | No overflow | No overflow | Sticky desktop sidebar |

### Cross-Page Interactive Flows Tested

- **Overview → OutfitDetail (`Flow A`):** Modal opens (`role="dialog"`), locks body scroll (`overflow: hidden`), `Like` and `Save outfit` update state, `Escape` closes modal.
- **Recommendations Sync (`Flow B`):** Saved and Liked states from Overview appear active on `/recommendations`; `Generate Outfits` rotates combinations while preserving saved state.
- **Saved Outfits Management (`Flow C1` & `Flow C2`):** Dynamic count (`8 saved outfits`), batches-of-6 `View more ↓` (`Showing 6 of 8` → `Showing 8 of 8`), sorting, removing all outfits triggers empty state (`Your next favorite outfit starts here.`), and `Find an outfit` navigates to `/recommendations`.
- **Preferences & Reset (`Flow D`):** Liked outfit appears in `Previously liked`; style/color chips show `Unsaved changes` until `Save preferences` (`Preferences saved`); `Reset learned preferences` confirmation modal clears feedback history (`No liked outfits yet.`) while preserving garments, saved outfits, and explicit style/color preferences.
- **Wardrobe & Overview Sync (`Flow E`):** Pagination (`1–10` / `11–14`), search (`"denim"`), adding a PNG garment via `AddClothingModal` updates count to `All · 15` and immediately updates Overview `WardrobeSummary` and `Recently added`.
- **Missing-Category Handling (`Flow F`):** Removing all `Shoes` items causes `/recommendations` to display `"Add at least one item in Shoes to generate outfits."` with a link to `/wardrobe`.
- **Mobile Navigation & Modal (`Flow G`):** At `390×844`, `OutfitDetail` opens full-screen, `Close` dismisses it, and bottom navigation routes to `/preferences`.

---

## 3. Remaining Limitations (Pre-Backend)

- **Session-Only State:** `WardrobeContext` state (`garments`, `savedOutfits`, `outfitFeedback`, `likedOutfits`, `preferences`, and `FileReader` data-URL images) lives in memory and resets on full page reload.
- **Placeholder ML Outputs:** Compatibility percentages, rankings, and explanations in `src/mocks/overview.ts` and `src/services/recommendations.ts` are static UI placeholders.
- **Category Constraint:** Outfit generation strictly requires at least one item in each of `Tops`, `Bottoms`, and `Shoes` (matching the validated local PyTorch pipeline).

---

## 4. Phase 4 Backend Integration Requirements

### Mock & Placeholder Modules to Replace

- `src/mocks/wardrobe.ts` (`INITIAL_WARDROBE_GARMENTS`) → `GET /api/wardrobe`
- `src/mocks/overview.ts` (`MOCK_FEATURED_OUTFIT`) → `GET /api/recommendations`
- `src/mocks/savedOutfits.ts` (`INITIAL_SAVED_OUTFITS`) → `GET /api/saved-outfits`
- `src/services/recommendations.ts` (`generateMockRecommendations` / `fetchOutfitRecommendations`) → `POST /api/recommendations/generate`

### Proposed FastAPI Endpoints

1. **Garment Upload & Classification:**
   - `POST /api/garments/classify` — Accepts multipart image (JPG/PNG/HEIC), runs `ViTFeatureExtractor` + `GarmentClassifier`, returns `{ mlCategory, displayCategory, confidence, embeddingId }`.
   - `POST /api/garments` — Persists garment image, metadata, and category (supporting user override).
2. **Wardrobe Management:**
   - `GET /api/wardrobe`, `PATCH /api/wardrobe/{id}`, `DELETE /api/wardrobe/{id}`
3. **Outfit Generation & Ranking:**
   - `POST /api/recommendations/generate` — Runs `generate_outfits` + `CompatibilityScorer` (`0.6 * compat + 0.4 * rank`) over user wardrobe embeddings and returns ranked `(Tops, Bottoms, Shoes)` outfits.
4. **Saved Outfits:**
   - `GET /api/saved-outfits`, `POST /api/saved-outfits`, `DELETE /api/saved-outfits/{id}`
5. **User Preferences & Feedback:**
   - `GET /api/preferences`, `PUT /api/preferences`
   - `POST /api/feedback` (like/dislike), `DELETE /api/feedback` (clean-slate reset)
