export type GarmentCategory =
  | "Tops"
  | "Bottoms"
  | "Shoes"
  | "Outerwear"
  | "Accessories";

/**
 * Exact 11-class category names from ml/models/category_names.json.
 * Kept separate from UI display categories so ML integration stays decoupled.
 */
export type MLGarmentCategory =
  | "accessories"
  | "all-body"
  | "bags"
  | "bottoms"
  | "hats"
  | "jewellery"
  | "outerwear"
  | "scarves"
  | "shoes"
  | "sunglasses"
  | "tops";

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory;
  mlCategory: MLGarmentCategory;
  color: string;
  addedAt: string;
  addedLabel: string;
  placeholderLabel: string;
  imageUrl?: string;
}

export interface Outfit {
  id: string;
  combinationKey?: string;
  editorialTag: string;
  detailEyebrow: string;
  title: string;
  description: string;
  compatibilityPercent: number;
  baseScore?: number | null;
  preferenceScore?: number | null;
  personalizedScore?: number | null;
  explanation: string;
  garments: Garment[];
}

export interface WardrobeCategoryCount {
  label: string;
  count: number;
}

export interface WardrobeStats {
  totalGarments: number;
  subtitle: string;
  categories: WardrobeCategoryCount[];
}

export interface SavedOutfit {
  id: string;
  savedAt: string;
  outfit: Outfit;
}

export type SavedOutfitsSortOption = "recent" | "oldest" | "name-asc";

export type StylePreference =
  | "Minimal"
  | "Casual"
  | "Classic"
  | "Tailored"
  | "Sporty"
  | "Relaxed";

export type ColorPreference =
  | "Black"
  | "White"
  | "Gray"
  | "Navy"
  | "Beige"
  | "Olive";

export interface UserPreferences {
  styles: StylePreference[];
  colors: ColorPreference[];
}

export interface LikedOutfit {
  id: string;
  likedAt: string;
  outfit: Outfit;
}

export type FeedbackState = "like" | "dislike" | null;

export type WardrobeSortOption =
  | "recent"
  | "oldest"
  | "name-asc"
  | "name-desc";
