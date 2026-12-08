import type {
  Garment,
  Outfit,
  SavedOutfitSummary,
  WardrobeStats,
} from "@/types/wardrobe";

/**
 * Static mock data for Phase 3.2 UI development.
 * Compatibility scores and explanations here are UI placeholders only
 * and do not represent live ML inference output.
 */
export const MOCK_USER_PROFILE = {
  firstName: "Alex",
  fullName: "Alex Morgan",
  accountLabel: "Personal wardrobe  ·  Account",
};

export const MOCK_FEATURED_OUTFIT: Outfit = {
  id: "outfit-01",
  editorialTag: "01  /  DAILY EDIT",
  detailEyebrow: "RECOMMENDED FOR YOU  /  01",
  title: "The effortless everyday",
  description:
    "White Oxford shirt, straight-leg denim and everyday sneakers.",
  compatibilityPercent: 94,
  explanation:
    "A crisp shirt balances the relaxed denim, while simple sneakers keep the palette light. An easy match for your minimal, casual style.",
  garments: [
    {
      id: "garment-01",
      name: "Oxford shirt",
      category: "Tops",
      color: "White",
      addedLabel: "Added this week",
      placeholderLabel: "TOP\nIMAGE",
    },
    {
      id: "garment-02",
      name: "Straight-leg denim",
      category: "Bottoms",
      color: "Blue",
      addedLabel: "Added this week",
      placeholderLabel: "BOTTOMS\nIMAGE",
    },
    {
      id: "garment-03",
      name: "Everyday sneakers",
      category: "Shoes",
      color: "White",
      addedLabel: "Added this week",
      placeholderLabel: "SHOES\nIMAGE",
    },
  ],
};

export const MOCK_RECENT_GARMENTS: Garment[] = [
  {
    id: "garment-01",
    name: "Oxford shirt",
    category: "Tops",
    color: "White",
    addedLabel: "Added this week",
    placeholderLabel: "TOPS IMAGE",
  },
  {
    id: "garment-02",
    name: "Straight-leg denim",
    category: "Bottoms",
    color: "Blue",
    addedLabel: "Added this week",
    placeholderLabel: "BOTTOMS IMAGE",
  },
  {
    id: "garment-03",
    name: "Everyday sneakers",
    category: "Shoes",
    color: "White",
    addedLabel: "Added this week",
    placeholderLabel: "SHOES IMAGE",
  },
  {
    id: "garment-04",
    name: "Wool overshirt",
    category: "Outerwear",
    color: "Charcoal",
    addedLabel: "Added this week",
    placeholderLabel: "OUTERWEAR IMAGE",
  },
];

export const MOCK_WARDROBE_STATS: WardrobeStats = {
  totalGarments: 48,
  subtitle: "Ready for more combinations",
  categories: [
    { label: "Tops", count: 18 },
    { label: "Bottoms", count: 12 },
    { label: "Shoes", count: 8 },
    { label: "Layers", count: 6 },
    { label: "Extras", count: 4 },
  ],
};

export const MOCK_SAVED_OUTFIT_PREVIEW: SavedOutfitSummary = {
  title: "Saved for later",
  subtitle: "Weekend uniform  ·  3 pieces",
  totalSavedCount: 8,
  placeholderLabel: "OUTFIT\nPREVIEW",
};
