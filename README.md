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

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Run the development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

3. Run linting:

   ```bash
   npm run lint
   ```

4. Build for production:

   ```bash
   npm run build
   ```

## Project Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Directory structure and architectural decisions
- [AGENTS.md](./AGENTS.md) — Development conventions and coding-agent guidelines
- [PROGRESS.md](./PROGRESS.md) — Phase tracking, completed tasks, and upcoming work
