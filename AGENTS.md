# AGENTS.md

Development conventions and instructions for contributors and AI coding agents working in the **Wearable** repository.

## Project Scope & Phase Discipline

- Respect the active project phase recorded in [PROGRESS.md](./PROGRESS.md).
- Do not implement unrequested features, backend endpoints, databases, authentication, or ML pipelines ahead of their scheduled phase.
- Preserve all existing academic and research files if present in the repository.
- Do not commit or push changes to Git without explicit user permission.

## Frontend Conventions

- **Framework:** Next.js App Router under `src/app/` with TypeScript (`strict: true`).
- **Path Aliases:** Use `@/*` (mapped to `./src/*` in `tsconfig.json`) for internal imports.
- **Styling:** Use **CSS Modules** (`*.module.css`) alongside `src/app/globals.css`, `src/styles/tokens.css`, and `src/styles/typography.css`.
  - **Do not** install or use Tailwind CSS or Bootstrap.
  - **Do not** invent colors, typography, spacing, shadows, or visual components. Design tokens and UI components must be derived from the Figma design when provided.
- **Icons:** Use `lucide-react` for UI icons (plus custom SVG assets in `public/icons/` when specified by Figma).
- **Modularity:** Keep concerns separated:
  - `src/app/` — App Router pages, layouts, and route-level metadata
  - `src/components/` — Reusable UI components
  - `src/layouts/` — Structural page/section layout wrappers
  - `src/styles/` — Design tokens and typography definitions
  - `src/hooks/` — Custom React hooks
  - `src/services/` — API clients and external service integrations
  - `src/types/` — Shared TypeScript interfaces and type definitions
  - `src/mocks/` — Mock data for pre-backend UI development
  - `src/utils/` — Pure helper functions

## Backend & ML Conventions

- `backend/` is reserved for the future Python + FastAPI API service.
- `ml/` is reserved for future PyTorch models, training/inference pipelines, and notebooks.
- Keep model weights, datasets, and virtual environments excluded via `.gitignore`.

## Verification Before Finishing

Before reporting work complete, verify:

1. `npm run lint` passes with zero errors.
2. `npm run build` succeeds cleanly.
3. The Next.js dev server (`npm run dev`) starts without runtime or configuration errors when relevant.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
