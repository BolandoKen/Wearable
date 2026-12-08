import { INITIAL_WARDROBE_GARMENTS } from "@/mocks/wardrobe";
import type { Outfit, SavedOutfitSummary } from "@/types/wardrobe";

/**
 * Static mock data for Phase 3.2/3.3 UI development.
 * Compatibility scores and explanations here are UI placeholders only
 * and do not represent live ML inference output.
 */
export const MOCK_USER_PROFILE = {
  firstName: "Alex",
  fullName: "Alex Morgan",
  accountLabel: "Personal wardrobe  ·  Account",
};

export const MOCK_FEATURED_OUTFIT: Outfit = {
  id: "outfit-garment-01-garment-02-garment-03",
  editorialTag: "01  /  DAILY EDIT",
  detailEyebrow: "RECOMMENDED FOR YOU  /  01",
  title: "The effortless everyday",
  description:
    "White Oxford shirt, straight-leg denim and everyday sneakers.",
  compatibilityPercent: 94,
  explanation:
    "A crisp shirt balances the relaxed denim, while simple sneakers keep the palette light. An easy match for your minimal, casual style.",
  garments: INITIAL_WARDROBE_GARMENTS.slice(0, 3),
};

export const MOCK_SAVED_OUTFIT_PREVIEW: SavedOutfitSummary = {
  title: "Saved for later",
  subtitle: "Weekend uniform  ·  3 pieces",
  totalSavedCount: 8,
  placeholderLabel: "OUTFIT\nPREVIEW",
};
