# Architecture

## Overview

Wearable is structured as a modular web application with a Next.js (App Router) frontend and reserved top-level workspaces for a future Python/FastAPI backend and PyTorch machine learning pipeline.

## Directory Structure

```text
Wearable/
├── backend/                  # Python + FastAPI + SQLite/Alembic backend
│   ├── alembic/              # Database migrations
│   ├── alembic.ini
│   ├── app/
│   │   ├── core/             # Settings (pydantic-settings)
│   │   ├── db/               # SQLAlchemy base & session (PRAGMA foreign_keys=ON)
│   │   ├── models/           # ORM models (garments, outfits, feedback, prefs)
│   │   ├── repositories/     # SQLAlchemy repositories (garments, outfits, saved, feedback, prefs)
│   │   ├── routers/          # FastAPI routers (health, garments, recommendations, saved_outfits, feedback, preferences)
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── services/         # ML classifier, ML recommender, temp uploads & storage
│   │   └── main.py           # FastAPI app entrypoint
│   ├── data/                 # Runtime SQLite DB (gitignored)
│   ├── storage/
│   │   ├── images/           # Permanent garment images (gitignored)
│   │   └── tmp/              # Staged classification uploads (gitignored)
│   ├── tests/                # Pytest suite (isolated test DB)
│   ├── requirements.txt
│   └── README.md
├── ml/                       # PyTorch ML models and local inference pipeline
│   ├── __init__.py
│   ├── models/               # Saved .pt weights (gitignored) & category_names.json
│   ├── notebooks/            # Original experimental notebook
│   ├── pipelines/            # Modular local inference modules
│   │   ├── __init__.py
│   │   ├── compatibility_scorer.py
│   │   ├── device.py
│   │   ├── feature_extractor.py
│   │   ├── garment_classifier.py
│   │   ├── inference_pipeline.py
│   │   ├── outfit_generator.py
│   │   └── outfit_ranker.py
│   ├── README.md
│   ├── requirements.txt
│   └── test_inference.py     # Standalone local inference CLI test script
├── public/                   # Static assets served at /
│   ├── fonts/
│   ├── icons/
│   └── images/
├── src/
│   ├── app/                  # Next.js App Router entrypoints
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   ├── page.tsx          # Overview page (/)
│   │   ├── preferences/      # Preferences page (/preferences)
│   │   ├── recommendations/  # Recommendations page (/recommendations)
│   │   ├── saved-outfits/    # Saved Outfits page (/saved-outfits)
│   │   └── wardrobe/         # My Wardrobe page (/wardrobe)
│   ├── components/           # Reusable UI components & CSS Modules
│   ├── context/              # Shared React Context + reducer state (WardrobeContext)
│   ├── hooks/                # Custom React hooks
│   ├── layouts/              # Page and section layout wrappers (AppShell)
│   ├── constants/            # Static single-user local profile metadata (user.ts)
│   ├── mocks/                # Legacy Phase 3 mock fixtures (unused at runtime)
│   ├── services/             # Typed API client & domain services (apiClient, wardrobe, recommendations, savedOutfits, feedback, preferences)
│   ├── styles/               # Global design tokens and typography
│   │   ├── tokens.css
│   │   └── typography.css
│   ├── types/                # Shared TypeScript types
│   └── utils/                # Pure utility functions (category mappings)
├── docs/
│   ├── API_CONTRACTS.md      # Implemented FastAPI endpoints & Phase 4.5 checklist
│   ├── DATABASE_SCHEMA.md    # SQLite schema, ERD & local storage design
│   ├── DESIGN_SYSTEM.md      # Extracted Figma design tokens & component inventory
│   └── FRONTEND_AUDIT.md     # Phase 3.7 audit report & Phase 4 API contracts
├── AGENTS.md
├── ARCHITECTURE.md
├── PROGRESS.md
├── README.md
├── eslint.config.mjs
├── next.config.ts
├── package.json
└── tsconfig.json
```

## Key Architectural Decisions

1. **Next.js App Router with `src/` and `@/*` Aliases**
   - Keeps application routes (`src/app/`) cleanly separated from reusable modules (`src/components/`, `src/services/`, `src/types/`, etc.) while enabling concise imports via `@/*`.

2. **CSS Modules + Token-First Styling (No Utility Frameworks)**
   - Tailwind CSS and Bootstrap are intentionally excluded so that styles map 1:1 to design tokens and specifications extracted from the Figma design in a later phase.
   - `src/styles/tokens.css` and `src/styles/typography.css` are imported at the top of `src/app/globals.css` as empty placeholders until Figma tokens are extracted.

3. **Decoupled Service & API Client Layers**
   - `src/services/apiClient.ts` provides centralized `fetch` handling, `AbortSignal` cancellation, typed `ApiError` normalization, and image URL resolution configured via `NEXT_PUBLIC_API_BASE_URL`.
   - `src/services/` (`wardrobe.ts`, `recommendations.ts`, `savedOutfits.ts`, `feedback.ts`, `preferences.ts`) connects all five Next.js App Router pages and `WardrobeContext` to the FastAPI backend with SQLite as the single source of truth.

4. **Co-located `backend/` and `ml/` Workspaces**
   - Top-level `backend/` and `ml/` directories prepare the repository for Python/FastAPI and PyTorch integration without coupling their tooling or dependencies to the Node.js frontend build.
