import { INITIAL_WARDROBE_GARMENTS } from "@/mocks/wardrobe";
import type { Garment, SavedOutfit } from "@/types/wardrobe";

function byId(id: string): Garment {
  const found = INITIAL_WARDROBE_GARMENTS.find((g) => g.id === id);
  if (!found) {
    throw new Error(`Missing mock garment: ${id}`);
  }
  return found;
}

/**
 * Initial saved outfits for Phase 3.5.
 * Every outfit follows the validated ML (Tops, Bottoms, Shoes) constraint
 * using garments from INITIAL_WARDROBE_GARMENTS.
 */
export const INITIAL_SAVED_OUTFITS: SavedOutfit[] = [
  {
    id: "saved-weekend-uniform",
    savedAt: "2026-12-08T12:00:00Z",
    outfit: {
      id: "saved-weekend-uniform",
      editorialTag: "01  /  SAVED ROTATION",
      detailEyebrow: "SAVED OUTFIT  /  01",
      title: "Weekend uniform",
      description:
        "Crewneck tee, straight-leg denim and canvas trainers for an easy weekend look.",
      compatibilityPercent: 89,
      explanation:
        "Placeholder UI score: relaxed staples pair cleanly for everyday repetition.",
      garments: [byId("garment-06"), byId("garment-02"), byId("garment-08")],
    },
  },
  {
    id: "saved-soft-structure",
    savedAt: "2026-12-08T11:30:00Z",
    outfit: {
      id: "saved-soft-structure",
      editorialTag: "02  /  SAVED ROTATION",
      detailEyebrow: "SAVED OUTFIT  /  02",
      title: "Soft structure",
      description:
        "Ribbed knit paired with tailored trousers and suede loafers.",
      compatibilityPercent: 91,
      explanation:
        "Placeholder UI score: textured knitwear balances tailored trousers.",
      garments: [byId("garment-10"), byId("garment-07"), byId("garment-12")],
    },
  },
  {
    id: "saved-city-layers",
    savedAt: "2026-12-08T11:00:00Z",
    outfit: {
      id: "saved-city-layers",
      editorialTag: "03  /  SAVED ROTATION",
      detailEyebrow: "SAVED OUTFIT  /  03",
      title: "City layers",
      description:
        "Crewneck tee, pleated chinos and everyday sneakers.",
      compatibilityPercent: 88,
      explanation:
        "Placeholder UI score: neutral tones keep the silhouette cohesive.",
      garments: [byId("garment-06"), byId("garment-11"), byId("garment-03")],
    },
  },
  {
    id: "saved-quieter-monday",
    savedAt: "2026-12-08T10:30:00Z",
    outfit: {
      id: "saved-quieter-monday",
      editorialTag: "04  /  SAVED ROTATION",
      detailEyebrow: "SAVED OUTFIT  /  04",
      title: "A quieter Monday",
      description:
        "Oxford shirt with tailored trousers and suede loafers.",
      compatibilityPercent: 92,
      explanation:
        "Placeholder UI score: crisp shirting pairs naturally with structured trousers.",
      garments: [byId("garment-01"), byId("garment-07"), byId("garment-12")],
    },
  },
  {
    id: "saved-off-duty",
    savedAt: "2026-12-08T10:00:00Z",
    outfit: {
      id: "saved-off-duty",
      editorialTag: "05  /  SAVED ROTATION",
      detailEyebrow: "SAVED OUTFIT  /  05",
      title: "Off-duty essentials",
      description:
        "Ribbed knit, straight-leg denim and canvas trainers.",
      compatibilityPercent: 87,
      explanation:
        "Placeholder UI score: tonal contrast between knitwear and denim.",
      garments: [byId("garment-10"), byId("garment-02"), byId("garment-08")],
    },
  },
  {
    id: "saved-everyday-rotation",
    savedAt: "2026-12-08T09:30:00Z",
    outfit: {
      id: "saved-everyday-rotation",
      editorialTag: "06  /  SAVED ROTATION",
      detailEyebrow: "SAVED OUTFIT  /  06",
      title: "Everyday rotation",
      description:
        "Linen overshirt, pleated chinos and canvas trainers.",
      compatibilityPercent: 86,
      explanation:
        "Placeholder UI score: breathable fabrics suited for casual wear.",
      garments: [byId("garment-13"), byId("garment-11"), byId("garment-08")],
    },
  },
  {
    id: "saved-neutral-staple",
    savedAt: "2026-12-08T09:00:00Z",
    outfit: {
      id: "saved-neutral-staple",
      editorialTag: "07  /  SAVED ROTATION",
      detailEyebrow: "SAVED OUTFIT  /  07",
      title: "Neutral staple",
      description:
        "Linen overshirt, tailored trousers and suede loafers.",
      compatibilityPercent: 90,
      explanation:
        "Placeholder UI score: earthy olive and grey tones complement each other.",
      garments: [byId("garment-13"), byId("garment-07"), byId("garment-12")],
    },
  },
];
