# Wearable Backend

Local **FastAPI + SQLite + SQLAlchemy + Alembic** backend service for Wearable.

## Environment & Installation

Uses the shared repository virtual environment (`.venv/`):

```bash
source .venv/bin/activate
pip install -r backend/requirements.txt
```

Copy `backend/.env.example` to `backend/.env` if you want to customize paths or CORS origins.

## Database Migrations (Alembic)

Create or update the SQLite database (`backend/data/wearable.db`):

```bash
.venv/bin/alembic -c backend/alembic.ini upgrade head
```

Generate a new migration after model changes:

```bash
.venv/bin/alembic -c backend/alembic.ini revision --autogenerate -m "describe_change"
```

## Running the API Server

```bash
.venv/bin/uvicorn backend.app.main:app --reload --port 8000
```

- Health check: `http://localhost:8000/health` and `http://localhost:8000/api/v1/health`
- OpenAPI docs: `http://localhost:8000/docs`

## Running Backend Tests

```bash
.venv/bin/python -m pytest backend/tests -v
```

> **Phase 4.1 Scope:** Foundation only (config, SQLite/Alembic schema, local storage service, health endpoints). ML model loading and CRUD/recommendation endpoints are scheduled for Phase 4.2+.
