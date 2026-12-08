import { apiRequest } from "@/services/apiClient";
import {
  buildScoreExplanation,
  computeCompatibilityPercent,
  mapOutfitItemsToGarments,
  type OutfitGarmentItemDTO,
} from "@/services/recommendations";
import type { FeedbackState, LikedOutfit } from "@/types/wardrobe";

export interface OutfitFeedbackResponseDTO {
  outfit_id: string;
  feedback: "like" | "dislike";
  created_at: string;
  updated_at: string;
}

export interface FeedbackListResponseDTO {
  items: OutfitFeedbackResponseDTO[];
  total: number;
}

export interface LikedOutfitResponseDTO {
  outfit_id: string;
  combination_key: string;
  title: string;
  compatibility_score: number | null;
  ranking_score: number | null;
  combined_score: number | null;
  items: OutfitGarmentItemDTO[];
  liked_at: string;
}

export interface LikedOutfitsListResponseDTO {
  items: LikedOutfitResponseDTO[];
  total: number;
}

export interface ResetFeedbackResponseDTO {
  cleared_count: number;
}

export function mapLikedOutfitDtoToLikedOutfit(
  dto: LikedOutfitResponseDTO
): LikedOutfit {
  return {
    id: dto.outfit_id,
    likedAt: dto.liked_at,
    outfit: {
      id: dto.outfit_id,
      editorialTag: "LIKED OUTFIT",
      detailEyebrow: "PREVIOUSLY LIKED",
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
      }),
      garments: mapOutfitItemsToGarments(dto.outfit_id, dto.items),
    },
  };
}

export async function listFeedback(
  signal?: AbortSignal
): Promise<Record<string, FeedbackState>> {
  const data = await apiRequest<FeedbackListResponseDTO>("/api/v1/feedback", {
    method: "GET",
    signal,
  });
  const map: Record<string, FeedbackState> = {};
  for (const item of data.items) {
    map[item.outfit_id] = item.feedback;
  }
  return map;
}

export async function listLikedOutfits(
  signal?: AbortSignal
): Promise<LikedOutfit[]> {
  const data = await apiRequest<LikedOutfitsListResponseDTO>(
    "/api/v1/feedback/liked",
    {
      method: "GET",
      signal,
    }
  );
  return data.items.map(mapLikedOutfitDtoToLikedOutfit);
}

export async function upsertFeedback(
  outfitId: string,
  feedback: "like" | "dislike",
  signal?: AbortSignal
): Promise<OutfitFeedbackResponseDTO> {
  return apiRequest<OutfitFeedbackResponseDTO>(
    `/api/v1/feedback/${encodeURIComponent(outfitId)}`,
    {
      method: "PUT",
      body: JSON.stringify({ feedback }),
      signal,
    }
  );
}

export async function deleteFeedback(
  outfitId: string,
  signal?: AbortSignal
): Promise<void> {
  await apiRequest<void>(
    `/api/v1/feedback/${encodeURIComponent(outfitId)}`,
    {
      method: "DELETE",
      signal,
    }
  );
}

export async function resetAllFeedback(signal?: AbortSignal): Promise<number> {
  const data = await apiRequest<ResetFeedbackResponseDTO>(
    "/api/v1/feedback",
    {
      method: "DELETE",
      signal,
    }
  );
  return data.cleared_count;
}
