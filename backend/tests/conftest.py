"""Isolated test database and storage fixtures."""

from pathlib import Path
from typing import Generator

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session, sessionmaker

from backend.app.core.config import BACKEND_DIR, Settings, get_settings
from backend.app.db.session import create_db_engine, get_db
from backend.app.main import create_app


@pytest.fixture
def isolated_env(tmp_path: Path) -> Generator[tuple[Settings, sessionmaker], None, None]:
    """Create an isolated migrated SQLite DB and temp image storage dir."""
    db_file = tmp_path / "test_wearable.db"
    storage_dir = tmp_path / "images"
    tmp_dir = tmp_path / "tmp"
    storage_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir.mkdir(parents=True, exist_ok=True)
    db_url = f"sqlite:///{db_file.as_posix()}"

    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)
    command.upgrade(alembic_cfg, "head")

    engine = create_db_engine(db_url)
    TestingSessionLocal = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    test_settings = Settings(
        database_url=db_url,
        image_storage_dir=storage_dir,
        temp_upload_dir=tmp_dir,
    )

    try:
        yield test_settings, TestingSessionLocal
    finally:
        engine.dispose()


@pytest.fixture
def db_session(isolated_env) -> Generator[Session, None, None]:
    """Provide a transactional test DB session."""
    _, TestingSessionLocal = isolated_env
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(isolated_env) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated DB and storage."""
    test_settings, TestingSessionLocal = isolated_env
    app = create_app()

    def _override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as test_client:
        yield test_client
