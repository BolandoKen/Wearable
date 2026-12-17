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
  base_score?: number | null;
  preference_score?: number;
  personalized_score?: number | null;
  is_strongest_match?: boolean;
  items: OutfitGarmentItemDTO[];
  created_at: string;
  updated_at: string;
}

export interface RecommendationsListResponseDTO {
  items: OutfitRecommendationDTO[];
  total_candidates: number;
  evaluated_candidates: number;
  excluded_feedback_count?: number;
  exploration_cycled?: boolean;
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
  excludedFeedbackCount: number;
  explorationCycled: boolean;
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
        color: item.removed_from_wardrobe ? "Removed from wardrobe" : "",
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
  preferenceScore?: number | null;
  personalizedScore?: number | null;
  scoresAreStale?: boolean;
}): string {
  if (params.scoresAreStale) {
    return "One or more garments in this outfit were removed from your wardrobe; historical match scores are preserved.";
  }

  let baseText: string;
  if (
    params.compatibilityScore !== null &&
    params.rankingScore !== null &&
    params.combinedScore !== null
  ) {
    const compatPct = Math.round(params.compatibilityScore * 100);
    const rankPct = Math.round(params.rankingScore * 100);
    const combinedPct = Math.round(params.combinedScore * 100);
    baseText = `Compatibility (${compatPct}%) and outfit ranker (${rankPct}%) combine for a ${combinedPct}% base match score.`;
  } else if (params.combinedScore !== null) {
    baseText = `Base ML match score: ${Math.round(params.combinedScore * 100)}%.`;
  } else {
    baseText = "Generated from your current wardrobe items.";
  }

  if (
    params.preferenceScore !== undefined &&
    params.preferenceScore !== null &&
    Math.abs(params.preferenceScore) > 1e-6 &&
    params.personalizedScore !== undefined &&
    params.personalizedScore !== null
  ) {
    const sign = params.preferenceScore >= 0 ? "+" : "";
    baseText += ` Personalized ranking score: ${params.personalizedScore.toFixed(3)} (preference alignment ${sign}${params.preferenceScore.toFixed(3)} at 0.3 weight).`;
  }

  return baseText;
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

  const baseScore = dto.base_score ?? dto.combined_score;
  const preferenceScore = dto.preference_score ?? 0;
  const personalizedScore = dto.personalized_score ?? baseScore;
  const isStrongestMatch = dto.is_strongest_match ?? rankNumber === 1;

  return {
    id: dto.id,
    combinationKey: dto.combination_key,
    editorialTag:
      rankNumber === 1
        ? isStrongestMatch
          ? `${paddedRank}  /  YOUR STRONGEST MATCH`
          : `${paddedRank}  /  PICKED FOR YOU`
        : `${paddedRank}  /  ALTERNATIVE EDIT`,
    detailEyebrow: `RECOMMENDED FOR YOU  /  ${paddedRank}`,
    title: dto.title,
    description: "",
    compatibilityPercent: computeCompatibilityPercent(
      baseScore,
      dto.compatibility_score
    ),
    baseScore,
    preferenceScore,
    personalizedScore,
    explanation: buildScoreExplanation({
      compatibilityScore: dto.compatibility_score,
      rankingScore: dto.ranking_score,
      combinedScore: baseScore,
      preferenceScore,
      personalizedScore,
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
    excludedFeedbackCount: dto.excluded_feedback_count ?? 0,
    explorationCycled: dto.exploration_cycled ?? false,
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

export interface GenerateRecommendationsOptions {
  topK?: number;
  seenCombinationKeys?: string[];
  recentCombinationKeys?: string[];
  diversify?: boolean;
}

export async function generateRecommendations(
  options: GenerateRecommendationsOptions = {},
  signal?: AbortSignal
): Promise<RecommendationResult> {
  const {
    topK = 4,
    seenCombinationKeys = [],
    recentCombinationKeys = [],
    diversify = true,
  } = options;
  const data = await apiRequest<RecommendationsListResponseDTO>(
    "/api/v1/recommendations/generate",
    {
      method: "POST",
      body: JSON.stringify({
        top_k: topK,
        seen_combination_keys: seenCombinationKeys,
        recent_combination_keys: recentCombinationKeys,
        diversify,
      }),
      signal,
    }
  );
  return mapRecommendationsResponse(data);
}
