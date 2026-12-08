# Wearable API Contracts (Phase 4.1–4.4)

Base URL (local development): `http://localhost:8000`  
OpenAPI Docs: `http://localhost:8000/docs`

---

## 1. Health & Readiness

- **`GET /health`** & **`GET /api/v1/health`**
  - **Response (`200`):** `{ status, app_name, version, database, storage_dir_exists, ml_classifier_status, ml_device, ml_recommender_status, ml_recommender_device }`

---

## 2. Garments & Classification (`/api/v1/garments`)

- **`POST /api/v1/garments/classify`** (`multipart/form-data`, field `file`)
  - Validates `<= 10 MB`, MIME (`image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`), PIL integrity.
  - **Response (`200`):** `{ upload_id, predicted_ml_category, predicted_display_category, confidence, embedding_dim, encoder_version, expires_at }`
  - **Errors:** `400` (empty/corrupted), `413` (>10 MB), `415` (unsupported MIME), `503` (ML init failure)
- **`POST /api/v1/garments`** (`application/json`)
  - **Request:** `{ upload_id, name, display_category, ml_category?, color? }`
  - **Response (`201`):** `GarmentResponse` (`id`, `name`, `display_category`, `ml_category`, `predicted_display_category`, `predicted_ml_category`, `classification_confidence`, `color`, `image_url`, `image_hash`, `has_valid_embedding`, `created_at`, `updated_at`)
  - **Errors:** `404` (upload not found), `410` (upload expired), `422` (validation error)
- **`GET /api/v1/garments`** (`?search=&category=&sort=recent|oldest|name-asc|name-desc&page=1&page_size=10`)
  - **Response (`200`):** `{ items: GarmentResponse[], total, page, page_size, total_pages }`
- **`GET /api/v1/garments/stats`**
  - **Response (`200`):** `{ total_garments, categories: [{ label, count }] }`
- **`GET /api/v1/garments/{garment_id}`** (`200` / `404`)
- **`GET /api/v1/garments/{garment_id}/image`** (`200` file stream / `404`)
- **`PATCH /api/v1/garments/{garment_id}`** (`{ name?, display_category?, ml_category?, color? }`) (`200` / `404`)
- **`PUT /api/v1/garments/{garment_id}/image`** (`multipart/form-data`, `file`) (`200` / `400` / `404` / `413` / `415`)
- **`DELETE /api/v1/garments/{garment_id}`** (`204` / `404`)

---

## 3. Outfit Generation, Ranking & Retrieval (`/api/v1/recommendations`, `/api/v1/outfits`)

- **`POST /api/v1/recommendations/generate`** (`{ top_k?: 1..50 }`, default `10`)
  - Uses cached 768-dim SQLite embeddings; computes `base_score = 0.6 * compatibility_score + 0.4 * ranking_score`, derives the 768-dim preference profile from `outfit_feedback` (`lr=0.2`), and personalizes all candidates via `personalized_score = base_score + 0.3 * preference_score` before `top_k` selection.
  - **Response (`200`):** `{ items: OutfitRecommendationResponse[], total_candidates, evaluated_candidates, truncated, missing_categories, skipped_garment_ids, generated_at }`
  - `OutfitRecommendationResponse` includes separate `compatibility_score`, `ranking_score`, `combined_score` (`base_score`), `base_score`, `preference_score`, and unbounded `personalized_score`.
- **`GET /api/v1/recommendations`** (`?top_k=10`)
  - Returns persisted non-stale outfits ranked by current adaptive preference memory.
- **`GET /api/v1/outfits/{outfit_id}`** (`200` / `404`)

---

## 4. Saved Outfits (`/api/v1/saved-outfits`)

- **`GET /api/v1/saved-outfits`** (`?sort=recent|oldest|name-asc&offset=0&limit=6`)
  - **Response (`200`):** `{ items: SavedOutfitResponse[], total, offset, limit, has_more }`
  - `SavedOutfitResponse`: `{ outfit_id, combination_key, title, compatibility_score, ranking_score, combined_score, scores_are_stale, items, saved_at }`
- **`GET /api/v1/saved-outfits/count`**
  - **Response (`200`):** `{ count }`
- **`POST /api/v1/saved-outfits`** (`{ outfit_id }`)
  - **Response (`201`):** `SavedOutfitResponse`
  - **Errors:** `404` (outfit not found), `409` (already saved)
- **`DELETE /api/v1/saved-outfits/{outfit_id}`** (`204` / `404`)

---

## 5. Outfit Feedback (`/api/v1/feedback`)

> **Note:** Feedback is persisted for future use and does not currently alter recommendation scores or ML weights.

- **`GET /api/v1/feedback`** → `{ items: [{ outfit_id, feedback, created_at, updated_at }], total }`
- **`GET /api/v1/feedback/liked`** → `{ items: [{ outfit_id, combination_key, title, compatibility_score, ranking_score, combined_score, items, liked_at }], total }`
- **`POST /api/v1/feedback`** (`{ outfit_id, feedback: "like" | "dislike" }`) (`200` / `404`)
- **`PUT /api/v1/feedback/{outfit_id}`** (`{ feedback: "like" | "dislike" }`) (`200` / `404`)
- **`DELETE /api/v1/feedback/{outfit_id}`** (`204` idempotent / `404` if outfit missing)
- **`DELETE /api/v1/feedback`** → `{ cleared_count }` (clears all feedback while preserving garments, saved outfits, and explicit preferences)

---

## 6. User Preferences (`/api/v1/preferences`)

> **Note:** Preferences are persisted for future use and do not currently alter recommendation scores.

- **Supported Styles:** `Minimal`, `Casual`, `Classic`, `Tailored`, `Sporty`, `Relaxed`
- **Supported Colors:** `Black`, `White`, `Gray`, `Navy`, `Beige`, `Olive`
- **`GET /api/v1/preferences`** → `{ styles: string[], colors: string[], updated_at }` (defaults to `[]`, `[]`)
- **`PUT /api/v1/preferences`** (`{ styles: StylePreference[], colors: ColorPreference[] }`) → deduplicated & persisted (`200` / `422` on invalid values)

---

## 7. Frontend Integration Checklist (Phase 4.5)

Replace the following mock/in-memory modules in `src/`:
1. `src/mocks/wardrobe.ts` (`INITIAL_WARDROBE_GARMENTS`) → `GET /api/v1/garments`, `GET /api/v1/garments/stats`
2. `src/components/AddClothingModal.tsx` (`FileReader` staging + manual-only panel) → `POST /api/v1/garments/classify` + `POST /api/v1/garments`
3. `src/app/wardrobe/page.tsx` (`updateGarment`, `removeGarment`) → `PATCH /api/v1/garments/{id}`, `PUT /api/v1/garments/{id}/image`, `DELETE /api/v1/garments/{id}`
4. `src/mocks/overview.ts` (`MOCK_FEATURED_OUTFIT`) & `src/services/recommendations.ts` (`generateMockRecommendations`) → `GET /api/v1/recommendations`, `POST /api/v1/recommendations/generate`
5. `src/mocks/savedOutfits.ts` (`INITIAL_SAVED_OUTFITS`) & `WardrobeContext` saved/feedback/preferences state → `/api/v1/saved-outfits`, `/api/v1/feedback`, `/api/v1/preferences`
