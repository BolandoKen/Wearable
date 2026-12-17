import { apiRequest, resolveVersionedApiUrl } from "@/services/apiClient";
import type {
  Garment,
  GarmentCategory,
  MLGarmentCategory,
  WardrobeSortOption,
  WardrobeStats,
} from "@/types/wardrobe";

export interface CategorySuggestionDTO {
  category: GarmentCategory;
  confidence: number;
}

export interface DuplicateGarmentMatchDTO {
  id: string;
  name: string;
  display_category: GarmentCategory;
}

export interface ClassifyGarmentResponseDTO {
  upload_id: string;
  predicted_ml_category: MLGarmentCategory;
  predicted_display_category: GarmentCategory;
  confidence: number;
  display_confidence?: number | null;
  display_margin?: number | null;
  is_uncertain?: boolean;
  top_suggestions?: CategorySuggestionDTO[];
  duplicate_match?: DuplicateGarmentMatchDTO | null;
  embedding_dim: number;
  encoder_version: string;
  expires_at: string;
}

export interface CreateGarmentRequestDTO {
  upload_id: string;
  name: string;
  display_category: GarmentCategory;
  ml_category?: MLGarmentCategory;
  color?: string | null;
}

export interface UpdateGarmentRequestDTO {
  name?: string;
  display_category?: GarmentCategory;
  ml_category?: MLGarmentCategory;
  color?: string | null;
}

export interface GarmentResponseDTO {
  id: string;
  name: string;
  display_category: GarmentCategory;
  ml_category: MLGarmentCategory;
  predicted_display_category: GarmentCategory | null;
  predicted_ml_category: MLGarmentCategory | null;
  classification_confidence: number | null;
  color: string | null;
  image_url: string;
  image_hash: string;
  has_valid_embedding: boolean;
  created_at: string;
  updated_at: string;
}

export interface GarmentListResponseDTO {
  items: GarmentResponseDTO[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface WardrobeStatsResponseDTO {
  total_garments: number;
  categories: Array<{
    label: GarmentCategory;
    count: number;
  }>;
}

export interface ListGarmentsParams {
  search?: string;
  category?: "All" | GarmentCategory;
  sort?: WardrobeSortOption;
  page?: number;
  pageSize?: number;
}

export interface PaginatedGarmentsResult {
  items: Garment[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function formatAddedLabel(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "Recently added";
  }

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const startOfAdded = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfAdded.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays <= 0) {
    return "Added today";
  }
  if (diffDays === 1) {
    return "Added yesterday";
  }
  if (diffDays < 7) {
    return `Added ${diffDays} days ago`;
  }

  return `Added ${parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })}`;
}

export function mapGarmentDtoToGarment(dto: GarmentResponseDTO): Garment {
  return {
    id: dto.id,
    name: dto.name,
    category: dto.display_category,
    mlCategory: dto.ml_category,
    color: dto.color?.trim() ?? "",
    addedAt: dto.created_at,
    addedLabel: formatAddedLabel(dto.created_at),
    placeholderLabel: `${dto.display_category.toUpperCase()} IMAGE`,
    imageUrl: resolveVersionedApiUrl(dto.image_url, dto.updated_at),
  };
}

export function mapStatsDtoToWardrobeStats(
  dto: WardrobeStatsResponseDTO
): WardrobeStats {
  return {
    totalGarments: dto.total_garments,
    subtitle:
      dto.total_garments === 0
        ? "Add garments to unlock outfit recommendations"
        : "Ready for more combinations",
    categories: dto.categories.map((entry) => ({
      label: entry.label,
      count: entry.count,
    })),
  };
}

export async function listGarments(
  params: ListGarmentsParams = {},
  signal?: AbortSignal
): Promise<PaginatedGarmentsResult> {
  const query = new URLSearchParams();
  if (params.search?.trim()) {
    query.set("search", params.search.trim());
  }
  if (params.category && params.category !== "All") {
    query.set("category", params.category);
  }
  if (params.sort) {
    query.set("sort", params.sort);
  }
  if (params.page !== undefined) {
    query.set("page", String(params.page));
  }
  if (params.pageSize !== undefined) {
    query.set("page_size", String(params.pageSize));
  }

  const qs = query.toString();
  const path = qs ? `/api/v1/garments?${qs}` : "/api/v1/garments";
  const data = await apiRequest<GarmentListResponseDTO>(path, {
    method: "GET",
    signal,
  });

  return {
    items: data.items.map(mapGarmentDtoToGarment),
    total: data.total,
    page: data.page,
    pageSize: data.page_size,
    totalPages: data.total_pages,
  };
}

export async function getGarment(
  garmentId: string,
  signal?: AbortSignal
): Promise<Garment> {
  const dto = await apiRequest<GarmentResponseDTO>(
    `/api/v1/garments/${encodeURIComponent(garmentId)}`,
    {
      method: "GET",
      signal,
    }
  );
  return mapGarmentDtoToGarment(dto);
}

export async function getWardrobeStats(
  signal?: AbortSignal
): Promise<WardrobeStats> {
  const dto = await apiRequest<WardrobeStatsResponseDTO>(
    "/api/v1/garments/stats",
    {
      method: "GET",
      signal,
    }
  );
  return mapStatsDtoToWardrobeStats(dto);
}

export async function classifyGarmentImage(
  file: File,
  signal?: AbortSignal
): Promise<ClassifyGarmentResponseDTO> {
  const formData = new FormData();
  formData.append("file", file);

  return apiRequest<ClassifyGarmentResponseDTO>("/api/v1/garments/classify", {
    method: "POST",
    body: formData,
    signal,
  });
}

export async function createGarment(
  payload: CreateGarmentRequestDTO,
  signal?: AbortSignal
): Promise<Garment> {
  const dto = await apiRequest<GarmentResponseDTO>("/api/v1/garments", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
  return mapGarmentDtoToGarment(dto);
}

export async function updateGarmentMetadata(
  garmentId: string,
  payload: UpdateGarmentRequestDTO,
  signal?: AbortSignal
): Promise<Garment> {
  const dto = await apiRequest<GarmentResponseDTO>(
    `/api/v1/garments/${encodeURIComponent(garmentId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
      signal,
    }
  );
  return mapGarmentDtoToGarment(dto);
}

export async function replaceGarmentImage(
  garmentId: string,
  file: File,
  signal?: AbortSignal
): Promise<Garment> {
  const formData = new FormData();
  formData.append("file", file);

  const dto = await apiRequest<GarmentResponseDTO>(
    `/api/v1/garments/${encodeURIComponent(garmentId)}/image`,
    {
      method: "PUT",
      body: formData,
      signal,
    }
  );
  return mapGarmentDtoToGarment(dto);
}

export async function deleteGarment(
  garmentId: string,
  signal?: AbortSignal
): Promise<void> {
  await apiRequest<void>(
    `/api/v1/garments/${encodeURIComponent(garmentId)}`,
    {
      method: "DELETE",
      signal,
    }
  );
}
