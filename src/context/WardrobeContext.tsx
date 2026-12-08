"use client";

import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import { INITIAL_SAVED_OUTFITS } from "@/mocks/savedOutfits";
import { INITIAL_WARDROBE_GARMENTS } from "@/mocks/wardrobe";
import type {
  FeedbackState,
  Garment,
  GarmentCategory,
  LikedOutfit,
  Outfit,
  SavedOutfit,
  UserPreferences,
  WardrobeStats,
} from "@/types/wardrobe";
import { DISPLAY_CATEGORIES, toMLCategory } from "@/utils/categories";

interface WardrobeState {
  garments: Garment[];
  savedOutfits: SavedOutfit[];
  outfitFeedback: Record<string, FeedbackState>;
  likedOutfits: LikedOutfit[];
  preferences: UserPreferences;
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
  | {
      type: "TOGGLE_SAVE_OUTFIT";
      payload: { outfitId: string; outfit?: Outfit };
    }
  | { type: "REMOVE_SAVED_OUTFIT"; payload: { outfitId: string } }
  | {
      type: "SET_OUTFIT_FEEDBACK";
      payload: { outfitId: string; feedback: FeedbackState; outfit?: Outfit };
    }
  | { type: "UPDATE_PREFERENCES"; payload: UserPreferences }
  | { type: "RESET_FEEDBACK_HISTORY" };

const INITIAL_PREFERENCES: UserPreferences = {
  styles: ["Minimal", "Casual"],
  colors: ["Black", "White", "Gray", "Navy"],
};

function resolveOutfitGarments(
  outfit: Outfit,
  garmentMap: Map<string, Garment>
): Outfit {
  return {
    ...outfit,
    garments: outfit.garments.map((snapshot) => {
      const live = garmentMap.get(snapshot.id);
      if (live) return live;
      return {
        ...snapshot,
        addedLabel: "Removed from wardrobe",
        placeholderLabel: `${snapshot.category.toUpperCase()}\nREMOVED`,
      };
    }),
  };
}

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
      const { outfitId, outfit } = action.payload;
      const exists = state.savedOutfits.some((item) => item.id === outfitId);
      if (exists) {
        return {
          ...state,
          savedOutfits: state.savedOutfits.filter(
            (item) => item.id !== outfitId
          ),
        };
      }
      if (!outfit) {
        return state;
      }
      const nextSaved: SavedOutfit = {
        id: outfitId,
        savedAt: new Date().toISOString(),
        outfit,
      };
      return {
        ...state,
        savedOutfits: [nextSaved, ...state.savedOutfits],
      };
    }

    case "REMOVE_SAVED_OUTFIT": {
      return {
        ...state,
        savedOutfits: state.savedOutfits.filter(
          (item) => item.id !== action.payload.outfitId
        ),
      };
    }

    case "SET_OUTFIT_FEEDBACK": {
      const { outfitId, feedback, outfit } = action.payload;
      let nextLikedOutfits = state.likedOutfits;

      if (feedback === "like" && outfit) {
        const alreadyLiked = state.likedOutfits.some(
          (item) => item.id === outfitId
        );
        if (!alreadyLiked) {
          nextLikedOutfits = [
            {
              id: outfitId,
              likedAt: new Date().toISOString(),
              outfit,
            },
            ...state.likedOutfits,
          ];
        }
      } else {
        nextLikedOutfits = state.likedOutfits.filter(
          (item) => item.id !== outfitId
        );
      }

      return {
        ...state,
        outfitFeedback: {
          ...state.outfitFeedback,
          [outfitId]: feedback,
        },
        likedOutfits: nextLikedOutfits,
      };
    }

    case "UPDATE_PREFERENCES": {
      return {
        ...state,
        preferences: {
          styles: [...action.payload.styles],
          colors: [...action.payload.colors],
        },
      };
    }

    case "RESET_FEEDBACK_HISTORY": {
      return {
        ...state,
        outfitFeedback: {},
        likedOutfits: [],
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
  savedOutfits: SavedOutfit[];
  savedOutfitIds: string[];
  outfitFeedback: Record<string, FeedbackState>;
  likedOutfits: LikedOutfit[];
  preferences: UserPreferences;
  addGarment: (input: AddGarmentInput) => void;
  updateGarment: (input: UpdateGarmentInput) => void;
  removeGarment: (id: string) => void;
  toggleSaveOutfit: (outfitId: string, outfit?: Outfit) => void;
  removeSavedOutfit: (outfitId: string) => void;
  setOutfitFeedback: (
    outfitId: string,
    feedback: FeedbackState,
    outfit?: Outfit
  ) => void;
  updatePreferences: (next: UserPreferences) => void;
  resetFeedbackHistory: () => void;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

export function WardrobeProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wardrobeReducer, {
    garments: INITIAL_WARDROBE_GARMENTS,
    savedOutfits: INITIAL_SAVED_OUTFITS,
    outfitFeedback: {},
    likedOutfits: [],
    preferences: INITIAL_PREFERENCES,
  });

  const value = useMemo<WardrobeContextValue>(() => {
    const counts = DISPLAY_CATEGORIES.reduce(
      (acc, cat) => {
        acc[cat] = 0;
        return acc;
      },
      {} as Record<GarmentCategory, number>
    );

    const garmentMap = new Map<string, Garment>();
    for (const garment of state.garments) {
      counts[garment.category] = (counts[garment.category] ?? 0) + 1;
      garmentMap.set(garment.id, garment);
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

    const resolvedSavedOutfits: SavedOutfit[] = state.savedOutfits.map(
      (saved) => ({
        ...saved,
        outfit: resolveOutfitGarments(saved.outfit, garmentMap),
      })
    );

    const resolvedLikedOutfits: LikedOutfit[] = state.likedOutfits.map(
      (liked) => ({
        ...liked,
        outfit: resolveOutfitGarments(liked.outfit, garmentMap),
      })
    );

    const savedOutfitIds = resolvedSavedOutfits.map((item) => item.id);

    return {
      garments: state.garments,
      categoryCounts: counts,
      wardrobeStats,
      recentGarments,
      savedOutfits: resolvedSavedOutfits,
      savedOutfitIds,
      outfitFeedback: state.outfitFeedback,
      likedOutfits: resolvedLikedOutfits,
      preferences: state.preferences,
      addGarment: (payload) => dispatch({ type: "ADD_GARMENT", payload }),
      updateGarment: (payload) => dispatch({ type: "UPDATE_GARMENT", payload }),
      removeGarment: (id) =>
        dispatch({ type: "REMOVE_GARMENT", payload: { id } }),
      toggleSaveOutfit: (outfitId, outfit) =>
        dispatch({
          type: "TOGGLE_SAVE_OUTFIT",
          payload: { outfitId, outfit },
        }),
      removeSavedOutfit: (outfitId) =>
        dispatch({ type: "REMOVE_SAVED_OUTFIT", payload: { outfitId } }),
      setOutfitFeedback: (outfitId, feedback, outfit) =>
        dispatch({
          type: "SET_OUTFIT_FEEDBACK",
          payload: { outfitId, feedback, outfit },
        }),
      updatePreferences: (payload) =>
        dispatch({ type: "UPDATE_PREFERENCES", payload }),
      resetFeedbackHistory: () => dispatch({ type: "RESET_FEEDBACK_HISTORY" }),
    };
  }, [
    state.garments,
    state.savedOutfits,
    state.outfitFeedback,
    state.likedOutfits,
    state.preferences,
  ]);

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
