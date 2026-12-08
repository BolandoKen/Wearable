import type { Garment, Outfit } from "@/types/wardrobe";

export interface RecommendationResult {
  featured: Outfit | null;
  alternatives: Outfit[];
  missingCategories: string[];
  isPlaceholderData: boolean;
}

const PRESET_METADATA: Array<{
  title: string;
  editorialTag: string;
  description: string;
  compatibilityPercent: number;
  explanation: string;
}> = [
  {
    title: "The effortless everyday",
    editorialTag: "01  /  YOUR STRONGEST MATCH",
    description:
      "A balanced silhouette and easy neutrals. Three pieces that work naturally together.",
    compatibilityPercent: 94,
    explanation:
      "Placeholder UI score: clean proportions and neutral tones pair reliably for everyday wear.",
  },
  {
    title: "Soft structure",
    editorialTag: "02  /  ALTERNATIVE EDIT",
    description:
      "Relaxed knitwear paired with tailored trousers and grounded footwear.",
    compatibilityPercent: 91,
    explanation:
      "Placeholder UI score: textured knitwear softens tailored lines while maintaining a cohesive palette.",
  },
  {
    title: "Weekend uniform",
    editorialTag: "03  /  ALTERNATIVE EDIT",
    description:
      "An understated everyday pairing built for comfort and repetition.",
    compatibilityPercent: 89,
    explanation:
      "Placeholder UI score: casual staples combine into an easy, low-effort rotation.",
  },
  {
    title: "A lighter layer",
    editorialTag: "04  /  ALTERNATIVE EDIT",
    description:
      "Breathable layers and tonal contrast suited for transitional weather.",
    compatibilityPercent: 87,
    explanation:
      "Placeholder UI score: lighter tones keep the silhouette balanced across seasons.",
  },
];

/**
 * Synchronous placeholder generator for initial/derived wardrobe state.
 * Mirrors the validated ML pipeline's (Tops, Bottoms, Shoes) constraint.
 */
export function generateMockRecommendations(
  garments: Garment[],
  rotationSeed = 0
): RecommendationResult {
  const tops = garments.filter((g) => g.category === "Tops");
  const bottoms = garments.filter((g) => g.category === "Bottoms");
  const shoes = garments.filter((g) => g.category === "Shoes");

  const missingCategories: string[] = [];
  if (tops.length === 0) missingCategories.push("Tops");
  if (bottoms.length === 0) missingCategories.push("Bottoms");
  if (shoes.length === 0) missingCategories.push("Shoes");

  if (missingCategories.length > 0) {
    return {
      featured: null,
      alternatives: [],
      missingCategories,
      isPlaceholderData: true,
    };
  }

  const combinations: Array<[Garment, Garment, Garment]> = [];
  for (const top of tops) {
    for (const bottom of bottoms) {
      for (const shoe of shoes) {
        combinations.push([top, bottom, shoe]);
      }
    }
  }

  const count = Math.min(4, combinations.length);
  const outfits: Outfit[] = [];

  for (let i = 0; i < count; i++) {
    const comboIndex = (i * 3 + rotationSeed) % combinations.length;
    const [top, bottom, shoe] = combinations[comboIndex];
    const preset = PRESET_METADATA[i] ?? PRESET_METADATA[PRESET_METADATA.length - 1];
    const outfitId = `outfit-${top.id}-${bottom.id}-${shoe.id}`;

    outfits.push({
      id: outfitId,
      editorialTag: preset.editorialTag,
      detailEyebrow: `RECOMMENDED FOR YOU  /  0${i + 1}`,
      title: preset.title,
      description: preset.description,
      compatibilityPercent: preset.compatibilityPercent,
      explanation: preset.explanation,
      garments: [top, bottom, shoe],
    });
  }

  return {
    featured: outfits[0] ?? null,
    alternatives: outfits.slice(1),
    missingCategories: [],
    isPlaceholderData: true,
  };
}

/**
 * Async recommendation service wrapper ready for Phase 4 FastAPI integration.
 */
export async function fetchOutfitRecommendations(
  garments: Garment[],
  rotationSeed = 0
): Promise<RecommendationResult> {
  return generateMockRecommendations(garments, rotationSeed);
}
