"""Garment classification and wardrobe CRUD API endpoints."""

import hashlib

import anyio
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.app.core.config import Settings, get_settings
from backend.app.db.session import get_db
from backend.app.models.garment import Garment
from backend.app.repositories.garment_repository import GarmentRepository
from backend.app.schemas.garment import (
    CategoryCountItem,
    CategorySuggestionItem,
    ClassifyGarmentResponse,
    CreateGarmentRequest,
    DuplicateGarmentMatch,
    GarmentListResponse,
    GarmentResponse,
    GarmentSortParam,
    UpdateGarmentRequest,
    WardrobeStatsResponse,
)
from backend.app.services.categories import DISPLAY_CATEGORIES, to_ml_category
from backend.app.services.ml_classifier import (
    GarmentInferenceService,
    ImageValidationError,
    InvalidImageError,
    MLServiceInitializationError,
    get_garment_inference_service,
)
from backend.app.services.storage import (
    ALLOWED_IMAGE_EXTENSIONS,
    LocalImageStorage,
    StorageSecurityError,
    UnsupportedMediaError,
)
from backend.app.services.temp_uploads import (
    TempUploadExpiredError,
    TempUploadNotFoundError,
    TempUploadStore,
)

router = APIRouter(prefix="/api/v1/garments", tags=["garments"])


def _get_storage(settings: Settings = Depends(get_settings)) -> LocalImageStorage:
    return LocalImageStorage(
        root_dir=settings.resolved_image_storage_dir(),
        max_bytes=settings.max_upload_bytes,
    )


def _get_temp_store(settings: Settings = Depends(get_settings)) -> TempUploadStore:
    return TempUploadStore(
        tmp_dir=settings.resolved_temp_upload_dir(),
        ttl_seconds=settings.temp_upload_ttl_seconds,
    )


def _serialize_garment(garment: Garment, encoder_version: str) -> GarmentResponse:
    has_valid_embedding = bool(
        garment.embedding is not None
        and garment.embedding.is_valid_for(garment, encoder_version)
    )
    return GarmentResponse(
        id=garment.id,
        name=garment.name,
        display_category=garment.display_category,  # type: ignore[arg-type]
        ml_category=garment.ml_category,  # type: ignore[arg-type]
        predicted_display_category=garment.predicted_display_category,  # type: ignore[arg-type]
        predicted_ml_category=garment.predicted_ml_category,  # type: ignore[arg-type]
        classification_confidence=garment.classification_confidence,
        color=garment.color,
        image_url=f"/api/v1/garments/{garment.id}/image",
        image_hash=garment.image_hash,
        has_valid_embedding=has_valid_embedding,
        created_at=garment.created_at,
        updated_at=garment.updated_at,
    )


async def _read_and_validate_upload(
    file: UploadFile,
    max_bytes: int,
) -> tuple[bytes, str]:
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=(
                f"Unsupported media type '{content_type}'. "
                "Supported types: JPEG, PNG, WebP, HEIC."
            ),
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.",
        )
    return content, content_type


@router.post(
    "/classify",
    response_model=ClassifyGarmentResponse,
    summary="Classify an uploaded garment image",
)
async def classify_garment_image(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    temp_store: TempUploadStore = Depends(_get_temp_store),
    inference: GarmentInferenceService = Depends(get_garment_inference_service),
) -> ClassifyGarmentResponse:
    """Validate, extract ViT embedding, and predict garment category without saving to DB."""
    content, content_type = await _read_and_validate_upload(
        file, settings.max_upload_bytes
    )

    try:
        result = await anyio.to_thread.run_sync(
            inference.classify_bytes, content
        )
        normalized_content, normalized_type = (
            GarmentInferenceService.normalize_image_for_browser(
                content, content_type
            )
        )
    except ImageValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except InvalidImageError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except MLServiceInitializationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    record = temp_store.create(
        content=normalized_content,
        content_type=normalized_type,
        embedding=result.embedding,
        encoder_version=result.encoder_version,
        predicted_ml_category=result.ml_category,
        predicted_display_category=result.display_category,
        confidence=result.confidence,
    )

    image_hash = hashlib.sha256(normalized_content).hexdigest()
    duplicate_garment = GarmentRepository(db).find_by_image_hash(image_hash)
    duplicate_match = (
        DuplicateGarmentMatch(
            id=duplicate_garment.id,
            name=duplicate_garment.name,
            display_category=duplicate_garment.display_category,  # type: ignore[arg-type]
        )
        if duplicate_garment is not None
        else None
    )

    suggestions = [
        CategorySuggestionItem(
            category=cat,  # type: ignore[arg-type]
            confidence=prob,
        )
        for cat, prob in result.top_suggestions
    ]

    return ClassifyGarmentResponse(
        upload_id=record.upload_id,
        predicted_ml_category=record.predicted_ml_category,  # type: ignore[arg-type]
        predicted_display_category=record.predicted_display_category,  # type: ignore[arg-type]
        confidence=record.confidence,
        display_confidence=result.display_confidence,
        display_margin=result.display_margin,
        is_uncertain=result.is_uncertain,
        top_suggestions=suggestions,
        duplicate_match=duplicate_match,
        embedding_dim=int(record.embedding.shape[0]),
        encoder_version=record.encoder_version,
        expires_at=record.expires_at,
    )


@router.post(
    "",
    response_model=GarmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Confirm and persist a staged garment",
)
def create_garment(
    payload: CreateGarmentRequest,
    db: Session = Depends(get_db),
    storage: LocalImageStorage = Depends(_get_storage),
    temp_store: TempUploadStore = Depends(_get_temp_store),
) -> GarmentResponse:
    """Persist staged garment image, metadata, and cached 768-dim embedding."""
    try:
        staged = temp_store.get(payload.upload_id)
    except TempUploadNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TempUploadExpiredError as exc:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail=str(exc),
        ) from exc

    confirmed_ml_category = payload.ml_category
    if confirmed_ml_category is None:
        if payload.display_category == staged.predicted_display_category:
            confirmed_ml_category = staged.predicted_ml_category  # type: ignore[assignment]
        else:
            confirmed_ml_category = to_ml_category(payload.display_category)

    image_bytes = staged.image_path.read_bytes()
    try:
        stored = storage.save_image(image_bytes, staged.content_type)
    except UnsupportedMediaError as exc:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=str(exc),
        ) from exc

    repo = GarmentRepository(db)
    try:
        garment = repo.create_with_embedding(
            name=payload.name,
            display_category=payload.display_category,
            ml_category=confirmed_ml_category,
            predicted_display_category=staged.predicted_display_category,
            predicted_ml_category=staged.predicted_ml_category,
            classification_confidence=staged.confidence,
            color=payload.color,
            image_path=stored.relative_path,
            image_hash=stored.sha256_hash,
            embedding=staged.embedding,
            encoder_version=staged.encoder_version,
        )
        db.commit()
    except Exception:
        db.rollback()
        storage.delete_image(stored.relative_path)
        raise

    temp_store.delete(staged.upload_id)
    return _serialize_garment(garment, staged.encoder_version)


@router.get(
    "/stats",
    response_model=WardrobeStatsResponse,
    summary="Retrieve wardrobe category counts",
)
def get_wardrobe_stats(db: Session = Depends(get_db)) -> WardrobeStatsResponse:
    repo = GarmentRepository(db)
    total, counts = repo.get_stats()
    return WardrobeStatsResponse(
        total_garments=total,
        categories=[
            CategoryCountItem(label=cat, count=counts[cat])
            for cat in DISPLAY_CATEGORIES
        ],
    )


@router.get(
    "",
    response_model=GarmentListResponse,
    summary="List garments with search, filter, sort, and pagination",
)
def list_garments(
    search: str | None = Query(default=None),
    category: str | None = Query(default=None),
    sort: GarmentSortParam = Query(default="recent"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
) -> GarmentListResponse:
    if category and category != "All" and category not in DISPLAY_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid category filter: {category}",
        )

    repo = GarmentRepository(db)
    items, total, total_pages = repo.list_garments(
        search=search,
        category=category,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    encoder_version = "google/vit-base-patch16-224-in21k"
    return GarmentListResponse(
        items=[_serialize_garment(item, encoder_version) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get(
    "/{garment_id}",
    response_model=GarmentResponse,
    summary="Retrieve a single garment",
)
def get_garment(
    garment_id: str,
    db: Session = Depends(get_db),
) -> GarmentResponse:
    repo = GarmentRepository(db)
    garment = repo.get_by_id(garment_id)
    if garment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Garment '{garment_id}' not found.",
        )
    return _serialize_garment(garment, "google/vit-base-patch16-224-in21k")


@router.get(
    "/{garment_id}/image",
    summary="Retrieve a stored garment image",
)
def get_garment_image(
    garment_id: str,
    db: Session = Depends(get_db),
    storage: LocalImageStorage = Depends(_get_storage),
) -> FileResponse:
    repo = GarmentRepository(db)
    garment = repo.get_by_id(garment_id)
    if garment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Garment '{garment_id}' not found.",
        )
    try:
        file_path = storage.resolve_safe_path(garment.image_path)
    except StorageSecurityError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid stored image path.",
        ) from exc

    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored image file is missing.",
        )
    return FileResponse(file_path)


@router.patch(
    "/{garment_id}",
    response_model=GarmentResponse,
    summary="Update garment metadata without re-extracting embeddings",
)
def update_garment_metadata(
    garment_id: str,
    payload: UpdateGarmentRequest,
    db: Session = Depends(get_db),
) -> GarmentResponse:
    repo = GarmentRepository(db)
    garment = repo.get_by_id(garment_id)
    if garment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Garment '{garment_id}' not found.",
        )

    next_ml_category = payload.ml_category
    if next_ml_category is None and payload.display_category is not None:
        next_ml_category = to_ml_category(payload.display_category)

    updated = repo.update_metadata(
        garment,
        name=payload.name,
        display_category=payload.display_category,
        ml_category=next_ml_category,
        color=payload.color,
    )
    db.commit()
    return _serialize_garment(updated, "google/vit-base-patch16-224-in21k")


@router.put(
    "/{garment_id}/image",
    response_model=GarmentResponse,
    summary="Replace garment image and regenerate its ViT embedding",
)
async def replace_garment_image(
    garment_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    storage: LocalImageStorage = Depends(_get_storage),
    inference: GarmentInferenceService = Depends(get_garment_inference_service),
) -> GarmentResponse:
    repo = GarmentRepository(db)
    garment = repo.get_by_id(garment_id)
    if garment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Garment '{garment_id}' not found.",
        )

    content, content_type = await _read_and_validate_upload(
        file, settings.max_upload_bytes
    )

    try:
        embedding, encoder_version = await anyio.to_thread.run_sync(
            inference.extract_embedding_bytes, content
        )
        normalized_content, normalized_type = (
            GarmentInferenceService.normalize_image_for_browser(
                content, content_type
            )
        )
    except ImageValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except InvalidImageError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except MLServiceInitializationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    old_image_path = garment.image_path
    stored = storage.save_image(normalized_content, normalized_type)
    try:
        updated = repo.replace_image_and_embedding(
            garment,
            image_path=stored.relative_path,
            image_hash=stored.sha256_hash,
            embedding=embedding,
            encoder_version=encoder_version,
        )
        db.commit()
    except Exception:
        db.rollback()
        storage.delete_image(stored.relative_path)
        raise

    if old_image_path != stored.relative_path:
        storage.delete_image(old_image_path)

    return _serialize_garment(updated, encoder_version)


@router.delete(
    "/{garment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a garment and its stored image",
)
def delete_garment(
    garment_id: str,
    db: Session = Depends(get_db),
    storage: LocalImageStorage = Depends(_get_storage),
) -> Response:
    repo = GarmentRepository(db)
    garment = repo.get_by_id(garment_id)
    if garment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Garment '{garment_id}' not found.",
        )

    image_path = garment.image_path
    repo.delete_garment(garment)
    db.commit()
    storage.delete_image(image_path)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
