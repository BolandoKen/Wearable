import type { GarmentCategory, MLGarmentCategory } from "@/types/wardrobe";

export const DISPLAY_CATEGORIES: GarmentCategory[] = [
  "Tops",
  "Bottoms",
  "Shoes",
  "Outerwear",
  "Accessories",
];

const DISPLAY_TO_ML: Record<GarmentCategory, MLGarmentCategory> = {
  Tops: "tops",
  Bottoms: "bottoms",
  Shoes: "shoes",
  Outerwear: "outerwear",
  Accessories: "accessories",
};

const ML_TO_DISPLAY: Record<MLGarmentCategory, GarmentCategory> = {
  tops: "Tops",
  bottoms: "Bottoms",
  shoes: "Shoes",
  outerwear: "Outerwear",
  accessories: "Accessories",
  "all-body": "Tops",
  bags: "Accessories",
  hats: "Accessories",
  jewellery: "Accessories",
  scarves: "Accessories",
  sunglasses: "Accessories",
};

export function toMLCategory(displayCategory: GarmentCategory): MLGarmentCategory {
  return DISPLAY_TO_ML[displayCategory];
}

export function toDisplayCategory(mlCategory: MLGarmentCategory): GarmentCategory {
  return ML_TO_DISPLAY[mlCategory];
}

