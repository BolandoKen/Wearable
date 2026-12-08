export type GarmentCategory =
  | "Tops"
  | "Bottoms"
  | "Shoes"
  | "Outerwear"
  | "Layers"
  | "Extras";

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory;
  color: string;
  addedLabel: string;
  placeholderLabel: string;
}

export interface Outfit {
  id: string;
  editorialTag: string;
  detailEyebrow: string;
  title: string;
  description: string;
  compatibilityPercent: number;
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

export interface SavedOutfitSummary {
  title: string;
  subtitle: string;
  totalSavedCount: number;
  placeholderLabel: string;
}

export type FeedbackState = "like" | "dislike" | null;
