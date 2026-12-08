import { apiRequest } from "@/services/apiClient";
import {
  buildScoreExplanation,
  computeCompatibilityPercent,
  mapOutfitItemsToGarments,
  type OutfitGarmentItemDTO,
} from "@/services/recommendations";
import type { SavedOutfit, SavedOutfitsSortOption } from "@/types/wardrobe";

export interface SavedOutfitResponseDTO {
  outfit_id: string;
  combination_key: string;
  title: string;
  compatibility_score: number | null;
  ranking_score: number | null;
  combined_score: number | null;
  scores_are_stale: boolean;
  items: OutfitGarmentItemDTO[];
  saved_at: string;
}

export interface SavedOutfitsListResponseDTO {
  items: SavedOutfitResponseDTO[];
  total: number;
  offset: number;
  limit: number;
  has_more: boolean;
}

export interface SavedOutfitsCountResponseDTO {
  count: number;
}

export interface PaginatedSavedOutfitsResult {
  items: SavedOutfit[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export function mapSavedOutfitDtoToSavedOutfit(
  dto: SavedOutfitResponseDTO
): SavedOutfit {
  return {
    id: dto.outfit_id,
    savedAt: dto.saved_at,
    outfit: {
      id: dto.outfit_id,
      editorialTag: "SAVED OUTFIT",
      detailEyebrow: "SAVED OUTFIT",
      title: dto.title,
      description: dto.items.map((item) => item.name).join(" · "),
      compatibilityPercent: computeCompatibilityPercent(
        dto.combined_score,
        dto.compatibility_score
      ),
      explanation: buildScoreExplanation({
        compatibilityScore: dto.compatibility_score,
        rankingScore: dto.ranking_score,
        combinedScore: dto.combined_score,
        scoresAreStale: dto.scores_are_stale,
      }),
      garments: mapOutfitItemsToGarments(dto.outfit_id, dto.items),
    },
  };
}

export async function listSavedOutfits(
  params: {
    sort?: SavedOutfitsSortOption;
    offset?: number;
    limit?: number;
  } = {},
  signal?: AbortSignal
): Promise<PaginatedSavedOutfitsResult> {
  const query = new URLSearchParams();
  if (params.sort) {
    query.set("sort", params.sort);
  }
  if (params.offset !== undefined) {
    query.set("offset", String(params.offset));
  }
  if (params.limit !== undefined) {
    query.set("limit", String(params.limit));
  }

  const qs = query.toString();
  const path = qs ? `/api/v1/saved-outfits?${qs}` : "/api/v1/saved-outfits";
  const data = await apiRequest<SavedOutfitsListResponseDTO>(path, {
    method: "GET",
    signal,
  });

  return {
    items: data.items.map(mapSavedOutfitDtoToSavedOutfit),
    total: data.total,
    offset: data.offset,
    limit: data.limit,
    hasMore: data.has_more,
  };
}

export async function getSavedOutfitsCount(
  signal?: AbortSignal
): Promise<number> {
  const data = await apiRequest<SavedOutfitsCountResponseDTO>(
    "/api/v1/saved-outfits/count",
    {
      method: "GET",
      signal,
    }
  );
  return data.count;
}

export async function saveOutfit(
  outfitId: string,
  signal?: AbortSignal
): Promise<SavedOutfit> {
  const dto = await apiRequest<SavedOutfitResponseDTO>("/api/v1/saved-outfits", {
    method: "POST",
    body: JSON.stringify({ outfit_id: outfitId }),
    signal,
  });
  return mapSavedOutfitDtoToSavedOutfit(dto);
}

export async function unsaveOutfit(
  outfitId: string,
  signal?: AbortSignal
): Promise<void> {
  await apiRequest<void>(
    `/api/v1/saved-outfits/${encodeURIComponent(outfitId)}`,
    {
      method: "DELETE",
      signal,
    }
  );
}
