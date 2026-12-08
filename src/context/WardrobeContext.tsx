"use client";

import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import { INITIAL_WARDROBE_GARMENTS } from "@/mocks/wardrobe";
import type {
  FeedbackState,
  Garment,
  GarmentCategory,
  WardrobeStats,
} from "@/types/wardrobe";
import { DISPLAY_CATEGORIES, toMLCategory } from "@/utils/categories";

interface WardrobeState {
  garments: Garment[];
  savedOutfitIds: string[];
  outfitFeedback: Record<string, FeedbackState>;
}

export interface AddGarmentInput {
  name: string;
  category: GarmentCategory;
  color?: string;
  imageUrl?: string;
}

export interface UpdateGarmentInput {
  id: string;
  name: string;
  category: GarmentCategory;
  color?: string;
  imageUrl?: string;
}

type WardrobeAction =
  | { type: "ADD_GARMENT"; payload: AddGarmentInput }
  | { type: "UPDATE_GARMENT"; payload: UpdateGarmentInput }
  | { type: "REMOVE_GARMENT"; payload: { id: string } }
  | { type: "TOGGLE_SAVE_OUTFIT"; payload: { outfitId: string } }
  | {
      type: "SET_OUTFIT_FEEDBACK";
      payload: { outfitId: string; feedback: FeedbackState };
    };

function wardrobeReducer(
  state: WardrobeState,
  action: WardrobeAction
): WardrobeState {
  switch (action.type) {
    case "ADD_GARMENT": {
      const id = `garment-${Date.now()}`;
      const newGarment: Garment = {
        id,
        name: action.payload.name.trim(),
        category: action.payload.category,
        mlCategory: toMLCategory(action.payload.category),
        color: action.payload.color?.trim() || "Unspecified",
        addedAt: new Date().toISOString(),
        addedLabel: "Added just now",
        placeholderLabel: `${action.payload.category.toUpperCase()} IMAGE`,
        imageUrl: action.payload.imageUrl,
      };
      return {
        ...state,
        garments: [newGarment, ...state.garments],
      };
    }

    case "UPDATE_GARMENT": {
      return {
        ...state,
        garments: state.garments.map((garment) =>
          garment.id === action.payload.id
            ? {
                ...garment,
                name: action.payload.name.trim(),
                category: action.payload.category,
                mlCategory: toMLCategory(action.payload.category),
                color: action.payload.color?.trim() || garment.color,
                placeholderLabel: `${action.payload.category.toUpperCase()} IMAGE`,
                imageUrl:
                  action.payload.imageUrl !== undefined
                    ? action.payload.imageUrl
                    : garment.imageUrl,
              }
            : garment
        ),
      };
    }

    case "REMOVE_GARMENT": {
      return {
        ...state,
        garments: state.garments.filter(
          (garment) => garment.id !== action.payload.id
        ),
      };
    }

    case "TOGGLE_SAVE_OUTFIT": {
      const { outfitId } = action.payload;
      const exists = state.savedOutfitIds.includes(outfitId);
      const savedOutfitIds = exists
        ? state.savedOutfitIds.filter((id) => id !== outfitId)
        : Array.from(new Set([...state.savedOutfitIds, outfitId]));
      return {
        ...state,
        savedOutfitIds,
      };
    }

    case "SET_OUTFIT_FEEDBACK": {
      const { outfitId, feedback } = action.payload;
      return {
        ...state,
        outfitFeedback: {
          ...state.outfitFeedback,
          [outfitId]: feedback,
        },
      };
    }

    default:
      return state;
  }
}

interface WardrobeContextValue {
  garments: Garment[];
  categoryCounts: Record<GarmentCategory, number>;
  wardrobeStats: WardrobeStats;
  recentGarments: Garment[];
  savedOutfitIds: string[];
  outfitFeedback: Record<string, FeedbackState>;
  addGarment: (input: AddGarmentInput) => void;
  updateGarment: (input: UpdateGarmentInput) => void;
  removeGarment: (id: string) => void;
  toggleSaveOutfit: (outfitId: string) => void;
  setOutfitFeedback: (outfitId: string, feedback: FeedbackState) => void;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

export function WardrobeProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wardrobeReducer, {
    garments: INITIAL_WARDROBE_GARMENTS,
    savedOutfitIds: [],
    outfitFeedback: {},
  });

  const value = useMemo<WardrobeContextValue>(() => {
    const counts = DISPLAY_CATEGORIES.reduce(
      (acc, cat) => {
        acc[cat] = 0;
        return acc;
      },
      {} as Record<GarmentCategory, number>
    );

    for (const garment of state.garments) {
      counts[garment.category] = (counts[garment.category] ?? 0) + 1;
    }

    const wardrobeStats: WardrobeStats = {
      totalGarments: state.garments.length,
      subtitle: "Ready for more combinations",
      categories: [
        { label: "Tops", count: counts.Tops },
        { label: "Bottoms", count: counts.Bottoms },
        { label: "Shoes", count: counts.Shoes },
        { label: "Outerwear", count: counts.Outerwear },
        { label: "Accessories", count: counts.Accessories },
      ],
    };

    const recentGarments = [...state.garments]
      .sort(
        (a, b) =>
          new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
      )
      .slice(0, 4);

    return {
      garments: state.garments,
      categoryCounts: counts,
      wardrobeStats,
      recentGarments,
      savedOutfitIds: state.savedOutfitIds,
      outfitFeedback: state.outfitFeedback,
      addGarment: (payload) => dispatch({ type: "ADD_GARMENT", payload }),
      updateGarment: (payload) => dispatch({ type: "UPDATE_GARMENT", payload }),
      removeGarment: (id) =>
        dispatch({ type: "REMOVE_GARMENT", payload: { id } }),
      toggleSaveOutfit: (outfitId) =>
        dispatch({ type: "TOGGLE_SAVE_OUTFIT", payload: { outfitId } }),
      setOutfitFeedback: (outfitId, feedback) =>
        dispatch({
          type: "SET_OUTFIT_FEEDBACK",
          payload: { outfitId, feedback },
        }),
    };
  }, [state.garments, state.savedOutfitIds, state.outfitFeedback]);

  return (
    <WardrobeContext.Provider value={value}>
      {children}
    </WardrobeContext.Provider>
  );
}

export function useWardrobe(): WardrobeContextValue {
  const ctx = useContext(WardrobeContext);
  if (!ctx) {
    throw new Error("useWardrobe must be used within a WardrobeProvider");
  }
  return ctx;
}
