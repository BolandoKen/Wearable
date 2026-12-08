import { apiRequest, resolveApiUrl } from "@/services/apiClient";
import type {
  Garment,
  GarmentCategory,
  MLGarmentCategory,
  Outfit,
} from "@/types/wardrobe";

export interface OutfitGarmentItemDTO {
  garment_id: string | null;
  position: number;
  name: string;
  display_category: string;
  ml_category: string;
  image_url: string | null;
  removed_from_wardrobe: boolean;
}

export interface OutfitRecommendationDTO {
  id: string;
  combination_key: string;
  rank: number | null;
  title: string;
  compatibility_score: number | null;
  ranking_score: number | null;
  combined_score: number | null;
  items: OutfitGarmentItemDTO[];
  created_at: string;
  updated_at: string;
}

export interface RecommendationsListResponseDTO {
  items: OutfitRecommendationDTO[];
  total_candidates: number;
  evaluated_candidates: number;
  truncated: boolean;
  missing_categories: string[];
  skipped_garment_ids: string[];
  generated_at: string;
}

export interface RecommendationResult {
  featured: Outfit | null;
  alternatives: Outfit[];
  missingCategories: string[];
  totalCandidates: number;
  evaluatedCandidates: number;
  truncated: boolean;
  generatedAt: string | null;
}

export function mapOutfitItemsToGarments(
  outfitId: string,
  items: OutfitGarmentItemDTO[]
): Garment[] {
  return [...items]
    .sort((a, b) => a.position - b.position)
    .map((item) => {
      const category = item.display_category as GarmentCategory;
      const mlCategory = item.ml_category as MLGarmentCategory;
      return {
        id: item.garment_id ?? `removed-${outfitId}-${item.position}`,
        name: item.name,
        category,
        mlCategory,
        color: item.removed_from_wardrobe ? "Removed" : "Wardrobe item",
        addedAt: "",
        addedLabel: item.removed_from_wardrobe
          ? "Removed from wardrobe"
          : "In your wardrobe",
        placeholderLabel: item.removed_from_wardrobe
          ? `${category.toUpperCase()}\nREMOVED`
          : `${category.toUpperCase()} IMAGE`,
        imageUrl: resolveApiUrl(item.image_url),
      };
    });
}

export function buildScoreExplanation(params: {
  compatibilityScore: number | null;
  rankingScore: number | null;
  combinedScore: number | null;
  scoresAreStale?: boolean;
}): string {
  if (params.scoresAreStale) {
    return "One or more garments in this outfit were removed from your wardrobe; historical compatibility scores are preserved.";
  }

  if (
    params.compatibilityScore !== null &&
    params.rankingScore !== null &&
    params.combinedScore !== null
  ) {
    const compatPct = Math.round(params.compatibilityScore * 100);
    const rankPct = Math.round(params.rankingScore * 100);
    const combinedPct = Math.round(params.combinedScore * 100);
    return `Scored by the compatibility model (${compatPct}%) and outfit ranker (${rankPct}%) for a ${combinedPct}% combined match.`;
  }

  if (params.combinedScore !== null) {
    return `Combined ML match score: ${Math.round(params.combinedScore * 100)}%.`;
  }

  return "Generated from your current wardrobe items.";
}

export function computeCompatibilityPercent(
  combinedScore: number | null,
  compatibilityScore: number | null
): number {
  const score = combinedScore ?? compatibilityScore ?? 0;
  return Math.round(score * 100);
}

export function mapRecommendationDtoToOutfit(
  dto: OutfitRecommendationDTO,
  index: number
): Outfit {
  const rankNumber = dto.rank ?? index + 1;
  const paddedRank = String(rankNumber).padStart(2, "0");

  return {
    id: dto.id,
    editorialTag:
      rankNumber === 1
        ? `${paddedRank}  /  YOUR STRONGEST MATCH`
        : `${paddedRank}  /  ALTERNATIVE EDIT`,
    detailEyebrow: `RECOMMENDED FOR YOU  /  ${paddedRank}`,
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
    garments: mapOutfitItemsToGarments(dto.id, dto.items),
  };
}

function mapRecommendationsResponse(
  dto: RecommendationsListResponseDTO
): RecommendationResult {
  const outfits = dto.items.map((item, idx) =>
    mapRecommendationDtoToOutfit(item, idx)
  );
  return {
    featured: outfits[0] ?? null,
    alternatives: outfits.slice(1),
    missingCategories: dto.missing_categories,
    totalCandidates: dto.total_candidates,
    evaluatedCandidates: dto.evaluated_candidates,
    truncated: dto.truncated,
    generatedAt: dto.generated_at,
  };
}

export async function getRecommendations(
  topK = 10,
  signal?: AbortSignal
): Promise<RecommendationResult> {
  const data = await apiRequest<RecommendationsListResponseDTO>(
    `/api/v1/recommendations?top_k=${encodeURIComponent(String(topK))}`,
    {
      method: "GET",
      signal,
    }
  );
  return mapRecommendationsResponse(data);
}

export async function generateRecommendations(
  topK = 10,
  signal?: AbortSignal
): Promise<RecommendationResult> {
  const data = await apiRequest<RecommendationsListResponseDTO>(
    "/api/v1/recommendations/generate",
    {
      method: "POST",
      body: JSON.stringify({ top_k: topK }),
      signal,
    }
  );
  return mapRecommendationsResponse(data);
}
