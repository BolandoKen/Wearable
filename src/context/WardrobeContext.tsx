"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import { INITIAL_SAVED_OUTFITS } from "@/mocks/savedOutfits";
import { getErrorMessage, isAbortError } from "@/services/apiClient";
import {
  createGarment,
  deleteGarment,
  getWardrobeStats,
  listGarments,
  replaceGarmentImage,
  updateGarmentMetadata,
} from "@/services/wardrobe";
import type {
  FeedbackState,
  Garment,
  GarmentCategory,
  LikedOutfit,
  MLGarmentCategory,
  Outfit,
  SavedOutfit,
  UserPreferences,
  WardrobeStats,
} from "@/types/wardrobe";
import { DISPLAY_CATEGORIES, toMLCategory } from "@/utils/categories";

function createEmptyStats(): WardrobeStats {
  return {
    totalGarments: 0,
    subtitle: "Add garments to unlock outfit recommendations",
    categories: DISPLAY_CATEGORIES.map((label) => ({ label, count: 0 })),
  };
}

interface WardrobeState {
  garments: Garment[];
  wardrobeStats: WardrobeStats;
  isLoadingWardrobe: boolean;
  wardrobeError: string | null;
  wardrobeVersion: number;
  // Remaining mock-backed state for Phase 4.5.3-4.5.4 integration
  savedOutfits: SavedOutfit[];
  outfitFeedback: Record<string, FeedbackState>;
  likedOutfits: LikedOutfit[];
  preferences: UserPreferences;
}

export interface ConfirmGarmentInput {
  uploadId: string;
  name: string;
  category: GarmentCategory;
  mlCategory?: MLGarmentCategory;
  color?: string;
}

export interface UpdateGarmentInput {
  id: string;
  name: string;
  category: GarmentCategory;
  color?: string;
  imageFile?: File | null;
}

type WardrobeAction =
  | { type: "WARDROBE_LOAD_START" }
  | {
      type: "WARDROBE_LOAD_SUCCESS";
      payload: { garments: Garment[]; stats: WardrobeStats };
    }
  | { type: "WARDROBE_LOAD_ERROR"; payload: { message: string } }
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
    case "WARDROBE_LOAD_START":
      return {
        ...state,
        isLoadingWardrobe: true,
        wardrobeError: null,
      };

    case "WARDROBE_LOAD_SUCCESS":
      return {
        ...state,
        garments: action.payload.garments,
        wardrobeStats: action.payload.stats,
        isLoadingWardrobe: false,
        wardrobeError: null,
        wardrobeVersion: state.wardrobeVersion + 1,
      };

    case "WARDROBE_LOAD_ERROR":
      return {
        ...state,
        isLoadingWardrobe: false,
        wardrobeError: action.payload.message,
      };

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
  isLoadingWardrobe: boolean;
  wardrobeError: string | null;
  wardrobeVersion: number;
  refreshWardrobe: () => Promise<void>;
  confirmGarment: (input: ConfirmGarmentInput) => Promise<Garment>;
  updateGarment: (input: UpdateGarmentInput) => Promise<Garment>;
  removeGarment: (id: string) => Promise<void>;
  // Remaining mock-backed state for Phase 4.5.3-4.5.4 integration
  savedOutfits: SavedOutfit[];
  savedOutfitIds: string[];
  outfitFeedback: Record<string, FeedbackState>;
  likedOutfits: LikedOutfit[];
  preferences: UserPreferences;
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
    garments: [],
    wardrobeStats: createEmptyStats(),
    isLoadingWardrobe: true,
    wardrobeError: null,
    wardrobeVersion: 0,
    savedOutfits: INITIAL_SAVED_OUTFITS,
    outfitFeedback: {},
    likedOutfits: [],
    preferences: INITIAL_PREFERENCES,
  });

  const refreshWardrobe = useCallback(async (signal?: AbortSignal) => {
    dispatch({ type: "WARDROBE_LOAD_START" });
    try {
      const [listResult, stats] = await Promise.all([
        listGarments({ sort: "recent", page: 1, pageSize: 100 }, signal),
        getWardrobeStats(signal),
      ]);
      dispatch({
        type: "WARDROBE_LOAD_SUCCESS",
        payload: {
          garments: listResult.items,
          stats,
        },
      });
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }
      dispatch({
        type: "WARDROBE_LOAD_ERROR",
        payload: {
          message: getErrorMessage(
            error,
            "Unable to load your wardrobe from the backend."
          ),
        },
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshWardrobe(controller.signal);
    return () => controller.abort();
  }, [refreshWardrobe]);

  const confirmGarment = useCallback(
    async (input: ConfirmGarmentInput): Promise<Garment> => {
      const created = await createGarment({
        upload_id: input.uploadId,
        name: input.name.trim(),
        display_category: input.category,
        ml_category: input.mlCategory,
        color: input.color?.trim() || null,
      });
      await refreshWardrobe();
      return created;
    },
    [refreshWardrobe]
  );

  const updateGarment = useCallback(
    async (input: UpdateGarmentInput): Promise<Garment> => {
      let updated = await updateGarmentMetadata(input.id, {
        name: input.name.trim(),
        display_category: input.category,
        ml_category: toMLCategory(input.category),
        color: input.color?.trim() || undefined,
      });

      if (input.imageFile) {
        updated = await replaceGarmentImage(input.id, input.imageFile);
      }

      await refreshWardrobe();
      return updated;
    },
    [refreshWardrobe]
  );

  const removeGarment = useCallback(
    async (id: string): Promise<void> => {
      await deleteGarment(id);
      await refreshWardrobe();
    },
    [refreshWardrobe]
  );

  const value = useMemo<WardrobeContextValue>(() => {
    const counts = DISPLAY_CATEGORIES.reduce(
      (acc, cat) => {
        acc[cat] = 0;
        return acc;
      },
      {} as Record<GarmentCategory, number>
    );

    for (const entry of state.wardrobeStats.categories) {
      if (entry.label in counts) {
        counts[entry.label as GarmentCategory] = entry.count;
      }
    }

    const garmentMap = new Map<string, Garment>();
    for (const garment of state.garments) {
      garmentMap.set(garment.id, garment);
    }

    const recentGarments = state.garments.slice(0, 4);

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
      wardrobeStats: state.wardrobeStats,
      recentGarments,
      isLoadingWardrobe: state.isLoadingWardrobe,
      wardrobeError: state.wardrobeError,
      wardrobeVersion: state.wardrobeVersion,
      refreshWardrobe: () => refreshWardrobe(),
      confirmGarment,
      updateGarment,
      removeGarment,
      savedOutfits: resolvedSavedOutfits,
      savedOutfitIds,
      outfitFeedback: state.outfitFeedback,
      likedOutfits: resolvedLikedOutfits,
      preferences: state.preferences,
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
    state.wardrobeStats,
    state.isLoadingWardrobe,
    state.wardrobeError,
    state.wardrobeVersion,
    state.savedOutfits,
    state.outfitFeedback,
    state.likedOutfits,
    state.preferences,
    refreshWardrobe,
    confirmGarment,
    updateGarment,
    removeGarment,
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
