# Wearable

Wearable is an AI-powered digital wardrobe and outfit recommendation web application. Users upload individual clothing images, and the system generates ranked outfit recommendations based on garment compatibility and available wardrobe items.

## Technology Stack

- **Frontend:** Next.js (App Router), React, TypeScript
- **Styling:** CSS Modules + global design tokens (`src/styles/`)
- **Icons:** Lucide React (`lucide-react`)
- **Linting:** ESLint (`eslint-config-next`)
- **Future Backend:** Python + FastAPI (`backend/`)
- **Future ML:** PyTorch (`ml/`)

## Prerequisites

- Node.js 20+ (verified with Node v24.8.0)
- npm 10+ (verified with npm 11.19.0)
- Python 3.10+ with `.venv/` configured for the FastAPI backend

## Environment Variables

Copy `.env.example` to `.env.local` for local frontend development:

```bash
cp .env.example .env.local
```

- `NEXT_PUBLIC_API_BASE_URL` — FastAPI backend base URL (defaults to `http://localhost:8000`).

## Getting Started

1. Start the FastAPI backend (in terminal 1):

   ```bash
   .venv/bin/alembic -c backend/alembic.ini upgrade head
   .venv/bin/uvicorn backend.app.main:app --reload --port 8000
   ```

2. Install frontend dependencies and start Next.js (in terminal 2):

   ```bash
   npm install
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

3. Run verification checks:

   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   .venv/bin/python -m pytest backend/tests -v
   ```

See [backend/README.md](./backend/README.md) and [ml/README.md](./ml/README.md) for backend and ML details.

## Project Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Directory structure and architectural decisions
- [AGENTS.md](./AGENTS.md) — Development conventions and coding-agent guidelines
- [PROGRESS.md](./PROGRESS.md) — Phase tracking, completed tasks, and upcoming work
- [docs/DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) — SQLite schema, ERD, and storage design
- [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) — Extracted Figma design tokens
- [docs/FRONTEND_AUDIT.md](./docs/FRONTEND_AUDIT.md) — Phase 3.7 audit report & API contracts
