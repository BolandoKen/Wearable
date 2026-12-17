"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { getErrorMessage, isAbortError } from "@/services/apiClient";
import {
  deleteFeedback,
  listFeedback,
  listLikedOutfits,
  resetAllFeedback,
  upsertFeedback,
} from "@/services/feedback";
import {
  getPreferences,
  updatePreferences as updatePreferencesApi,
} from "@/services/preferences";
import {
  generateRecommendations,
  getRecommendations,
  type RecommendationResult,
} from "@/services/recommendations";
import {
  listSavedOutfits,
  saveOutfit,
  unsaveOutfit,
} from "@/services/savedOutfits";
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

function createEmptyRecommendations(): RecommendationResult {
  return {
    featured: null,
    alternatives: [],
    missingCategories: [],
    totalCandidates: 0,
    evaluatedCandidates: 0,
    excludedFeedbackCount: 0,
    explorationCycled: false,
    truncated: false,
    generatedAt: null,
  };
}

interface WardrobeState {
  garments: Garment[];
  wardrobeStats: WardrobeStats;
  isLoadingWardrobe: boolean;
  wardrobeError: string | null;
  wardrobeVersion: number;

  recommendations: RecommendationResult;
  isLoadingRecommendations: boolean;
  isGeneratingRecommendations: boolean;
  recommendationsError: string | null;

  savedOutfits: SavedOutfit[];
  savedOutfitsTotal: number;
  savedOutfitsVersion: number;
  isLoadingSavedOutfits: boolean;
  savedOutfitsError: string | null;

  outfitFeedback: Record<string, FeedbackState>;
  likedOutfits: LikedOutfit[];
  isLoadingFeedback: boolean;
  feedbackError: string | null;

  preferences: UserPreferences;
  isLoadingPreferences: boolean;
  preferencesError: string | null;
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
  | { type: "RECOMMENDATIONS_LOAD_START" }
  | { type: "RECOMMENDATIONS_GENERATE_START" }
  | {
      type: "RECOMMENDATIONS_LOAD_SUCCESS";
      payload: RecommendationResult;
    }
  | { type: "RECOMMENDATIONS_LOAD_ERROR"; payload: { message: string } }
  | { type: "SAVED_LOAD_START" }
  | {
      type: "SAVED_LOAD_SUCCESS";
      payload: { items: SavedOutfit[]; total: number };
    }
  | { type: "SAVED_LOAD_ERROR"; payload: { message: string } }
  | { type: "FEEDBACK_LOAD_START" }
  | {
      type: "FEEDBACK_LOAD_SUCCESS";
      payload: {
        feedbackMap: Record<string, FeedbackState>;
        likedOutfits: LikedOutfit[];
      };
    }
  | { type: "FEEDBACK_LOAD_ERROR"; payload: { message: string } }
  | { type: "PREFERENCES_LOAD_START" }
  | { type: "PREFERENCES_LOAD_SUCCESS"; payload: UserPreferences }
  | { type: "PREFERENCES_LOAD_ERROR"; payload: { message: string } };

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
      return { ...state, isLoadingWardrobe: true, wardrobeError: null };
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

    case "RECOMMENDATIONS_LOAD_START":
      return {
        ...state,
        isLoadingRecommendations: true,
        recommendationsError: null,
      };
    case "RECOMMENDATIONS_GENERATE_START":
      return {
        ...state,
        isGeneratingRecommendations: true,
        recommendationsError: null,
      };
    case "RECOMMENDATIONS_LOAD_SUCCESS":
      return {
        ...state,
        recommendations: action.payload,
        isLoadingRecommendations: false,
        isGeneratingRecommendations: false,
        recommendationsError: null,
      };
    case "RECOMMENDATIONS_LOAD_ERROR":
      return {
        ...state,
        isLoadingRecommendations: false,
        isGeneratingRecommendations: false,
        recommendationsError: action.payload.message,
      };

    case "SAVED_LOAD_START":
      return { ...state, isLoadingSavedOutfits: true, savedOutfitsError: null };
    case "SAVED_LOAD_SUCCESS":
      return {
        ...state,
        savedOutfits: action.payload.items,
        savedOutfitsTotal: action.payload.total,
        savedOutfitsVersion: state.savedOutfitsVersion + 1,
        isLoadingSavedOutfits: false,
        savedOutfitsError: null,
      };
    case "SAVED_LOAD_ERROR":
      return {
        ...state,
        isLoadingSavedOutfits: false,
        savedOutfitsError: action.payload.message,
      };

    case "FEEDBACK_LOAD_START":
      return { ...state, isLoadingFeedback: true, feedbackError: null };
    case "FEEDBACK_LOAD_SUCCESS":
      return {
        ...state,
        outfitFeedback: action.payload.feedbackMap,
        likedOutfits: action.payload.likedOutfits,
        isLoadingFeedback: false,
        feedbackError: null,
      };
    case "FEEDBACK_LOAD_ERROR":
      return {
        ...state,
        isLoadingFeedback: false,
        feedbackError: action.payload.message,
      };

    case "PREFERENCES_LOAD_START":
      return { ...state, isLoadingPreferences: true, preferencesError: null };
    case "PREFERENCES_LOAD_SUCCESS":
      return {
        ...state,
        preferences: action.payload,
        isLoadingPreferences: false,
        preferencesError: null,
      };
    case "PREFERENCES_LOAD_ERROR":
      return {
        ...state,
        isLoadingPreferences: false,
        preferencesError: action.payload.message,
      };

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

  recommendations: RecommendationResult;
  isLoadingRecommendations: boolean;
  isGeneratingRecommendations: boolean;
  recommendationsError: string | null;
  refreshRecommendations: () => Promise<void>;
  generateOutfits: () => Promise<RecommendationResult>;

  savedOutfits: SavedOutfit[];
  savedOutfitIds: string[];
  savedOutfitsTotal: number;
  savedOutfitsVersion: number;
  isLoadingSavedOutfits: boolean;
  savedOutfitsError: string | null;
  refreshSavedOutfits: () => Promise<void>;
  toggleSaveOutfit: (outfitId: string) => Promise<void>;
  removeSavedOutfit: (outfitId: string) => Promise<void>;

  outfitFeedback: Record<string, FeedbackState>;
  likedOutfits: LikedOutfit[];
  isLoadingFeedback: boolean;
  feedbackError: string | null;
  refreshFeedback: () => Promise<void>;
  setOutfitFeedback: (
    outfitId: string,
    feedback: FeedbackState
  ) => Promise<void>;
  resetFeedbackHistory: () => Promise<void>;

  preferences: UserPreferences;
  isLoadingPreferences: boolean;
  preferencesError: string | null;
  refreshPreferences: () => Promise<void>;
  updatePreferences: (next: UserPreferences) => Promise<UserPreferences>;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

export function WardrobeProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wardrobeReducer, {
    garments: [],
    wardrobeStats: createEmptyStats(),
    isLoadingWardrobe: true,
    wardrobeError: null,
    wardrobeVersion: 0,

    recommendations: createEmptyRecommendations(),
    isLoadingRecommendations: true,
    isGeneratingRecommendations: false,
    recommendationsError: null,

    savedOutfits: [],
    savedOutfitsTotal: 0,
    savedOutfitsVersion: 0,
    isLoadingSavedOutfits: true,
    savedOutfitsError: null,

    outfitFeedback: {},
    likedOutfits: [],
    isLoadingFeedback: true,
    feedbackError: null,

    preferences: { styles: [], colors: [] },
    isLoadingPreferences: true,
    preferencesError: null,
  });

  // Session-only exploration history tracking only outfits actually displayed to the user.
  const seenCombinationKeysRef = useRef<string[]>([]);
  // Concurrency & stale-response guards for recommendation fetches and generation clicks.
  const recommendationsSeqRef = useRef(0);
  const refreshRecommendationsAbortRef = useRef<AbortController | null>(null);
  const generateInFlightRef = useRef<Promise<RecommendationResult> | null>(null);
  const generateInFlightTokenRef = useRef<object | null>(null);
  const currentRecommendationsRef = useRef<RecommendationResult>(
    state.recommendations
  );
  useEffect(() => {
    currentRecommendationsRef.current = state.recommendations;
  }, [state.recommendations]);

  const refreshWardrobe = useCallback(async (signal?: AbortSignal) => {
    dispatch({ type: "WARDROBE_LOAD_START" });
    try {
      const [listResult, stats] = await Promise.all([
        listGarments({ sort: "recent", page: 1, pageSize: 100 }, signal),
        getWardrobeStats(signal),
      ]);
      dispatch({
        type: "WARDROBE_LOAD_SUCCESS",
        payload: { garments: listResult.items, stats },
      });
    } catch (error) {
      if (isAbortError(error)) return;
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

  const refreshRecommendations = useCallback(async (signal?: AbortSignal) => {
    const seq = ++recommendationsSeqRef.current;
    refreshRecommendationsAbortRef.current?.abort();
    const localController = new AbortController();
    refreshRecommendationsAbortRef.current = localController;

    const onCallerAbort = () => localController.abort();
    if (signal) {
      if (signal.aborted) {
        localController.abort();
      } else {
        signal.addEventListener("abort", onCallerAbort, { once: true });
      }
    }

    dispatch({ type: "RECOMMENDATIONS_LOAD_START" });
    try {
      const result = await getRecommendations(10, localController.signal);
      if (seq !== recommendationsSeqRef.current) return;
      dispatch({ type: "RECOMMENDATIONS_LOAD_SUCCESS", payload: result });
    } catch (error) {
      if (isAbortError(error) || seq !== recommendationsSeqRef.current) return;
      dispatch({
        type: "RECOMMENDATIONS_LOAD_ERROR",
        payload: {
          message: getErrorMessage(
            error,
            "Unable to load outfit recommendations from the backend."
          ),
        },
      });
    } finally {
      if (signal) {
        signal.removeEventListener("abort", onCallerAbort);
      }
      if (refreshRecommendationsAbortRef.current === localController) {
        refreshRecommendationsAbortRef.current = null;
      }
    }
  }, []);

  const generateOutfits = useCallback((): Promise<RecommendationResult> => {
    if (generateInFlightRef.current) {
      return generateInFlightRef.current;
    }

    const seq = ++recommendationsSeqRef.current;
    const token = {};
    generateInFlightTokenRef.current = token;
    refreshRecommendationsAbortRef.current?.abort();
    dispatch({ type: "RECOMMENDATIONS_GENERATE_START" });

    const run = (async () => {
      try {
        const snapshot = currentRecommendationsRef.current;
        const currentlyDisplayed = [
          snapshot.featured,
          ...snapshot.alternatives.slice(0, 3),
        ].filter((item): item is Outfit => item !== null);
        const recentKeys = currentlyDisplayed
          .map((item) => item.combinationKey)
          .filter((key): key is string => Boolean(key));

        const requestSeenSet = new Set([
          ...seenCombinationKeysRef.current,
          ...recentKeys,
        ]);

        const result = await generateRecommendations({
          topK: 4,
          seenCombinationKeys: Array.from(requestSeenSet),
          recentCombinationKeys: recentKeys,
          diversify: true,
        });

        if (seq !== recommendationsSeqRef.current) {
          return result;
        }

        const nextDisplayedKeys = [
          result.featured,
          ...result.alternatives.slice(0, 3),
        ]
          .filter((item): item is Outfit => item !== null)
          .map((item) => item.combinationKey)
          .filter((key): key is string => Boolean(key));

        if (result.explorationCycled) {
          seenCombinationKeysRef.current = nextDisplayedKeys;
        } else {
          for (const key of nextDisplayedKeys) {
            requestSeenSet.add(key);
          }
          seenCombinationKeysRef.current = Array.from(requestSeenSet);
        }

        dispatch({ type: "RECOMMENDATIONS_LOAD_SUCCESS", payload: result });
        return result;
      } catch (error) {
        if (seq === recommendationsSeqRef.current) {
          dispatch({
            type: "RECOMMENDATIONS_LOAD_ERROR",
            payload: {
              message: getErrorMessage(
                error,
                "Unable to generate outfit recommendations right now."
              ),
            },
          });
        }
        throw error;
      } finally {
        if (generateInFlightTokenRef.current === token) {
          generateInFlightRef.current = null;
          generateInFlightTokenRef.current = null;
        }
      }
    })();

    generateInFlightRef.current = run;
    return run;
  }, []);

  const refreshSavedOutfits = useCallback(async (signal?: AbortSignal) => {
    dispatch({ type: "SAVED_LOAD_START" });
    try {
      const result = await listSavedOutfits(
        { sort: "recent", offset: 0, limit: 100 },
        signal
      );
      dispatch({
        type: "SAVED_LOAD_SUCCESS",
        payload: { items: result.items, total: result.total },
      });
    } catch (error) {
      if (isAbortError(error)) return;
      dispatch({
        type: "SAVED_LOAD_ERROR",
        payload: {
          message: getErrorMessage(
            error,
            "Unable to load saved outfits from the backend."
          ),
        },
      });
    }
  }, []);

  const refreshFeedback = useCallback(async (signal?: AbortSignal) => {
    dispatch({ type: "FEEDBACK_LOAD_START" });
    try {
      const [feedbackMap, likedOutfits] = await Promise.all([
        listFeedback(signal),
        listLikedOutfits(signal),
      ]);
      dispatch({
        type: "FEEDBACK_LOAD_SUCCESS",
        payload: { feedbackMap, likedOutfits },
      });
    } catch (error) {
      if (isAbortError(error)) return;
      dispatch({
        type: "FEEDBACK_LOAD_ERROR",
        payload: {
          message: getErrorMessage(
            error,
            "Unable to load outfit feedback from the backend."
          ),
        },
      });
    }
  }, []);

  const refreshPreferences = useCallback(async (signal?: AbortSignal) => {
    dispatch({ type: "PREFERENCES_LOAD_START" });
    try {
      const prefs = await getPreferences(signal);
      dispatch({ type: "PREFERENCES_LOAD_SUCCESS", payload: prefs });
    } catch (error) {
      if (isAbortError(error)) return;
      dispatch({
        type: "PREFERENCES_LOAD_ERROR",
        payload: {
          message: getErrorMessage(
            error,
            "Unable to load preferences from the backend."
          ),
        },
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      refreshWardrobe(controller.signal),
      refreshRecommendations(controller.signal),
      refreshSavedOutfits(controller.signal),
      refreshFeedback(controller.signal),
      refreshPreferences(controller.signal),
    ]);
    return () => controller.abort();
  }, [
    refreshWardrobe,
    refreshRecommendations,
    refreshSavedOutfits,
    refreshFeedback,
    refreshPreferences,
  ]);

  const confirmGarment = useCallback(
    async (input: ConfirmGarmentInput): Promise<Garment> => {
      const created = await createGarment({
        upload_id: input.uploadId,
        name: input.name.trim(),
        display_category: input.category,
        ml_category: input.mlCategory,
        color: input.color?.trim() || null,
      });
      await Promise.all([refreshWardrobe(), refreshRecommendations()]);
      return created;
    },
    [refreshWardrobe, refreshRecommendations]
  );

  const updateGarment = useCallback(
    async (input: UpdateGarmentInput): Promise<Garment> => {
      const existing = state.garments.find((g) => g.id === input.id);
      const categoryChanged =
        existing !== undefined && existing.category !== input.category;

      let updated = await updateGarmentMetadata(input.id, {
        name: input.name.trim(),
        display_category: input.category,
        ml_category: toMLCategory(input.category),
        color: input.color?.trim() || undefined,
      });

      if (input.imageFile) {
        updated = await replaceGarmentImage(input.id, input.imageFile);
      }

      if (input.imageFile || categoryChanged) {
        seenCombinationKeysRef.current = seenCombinationKeysRef.current.filter(
          (key) => !key.split("|").includes(input.id)
        );
      }

      await Promise.all([
        refreshWardrobe(),
        refreshRecommendations(),
        refreshSavedOutfits(),
        refreshFeedback(),
      ]);
      return updated;
    },
    [
      state.garments,
      refreshWardrobe,
      refreshRecommendations,
      refreshSavedOutfits,
      refreshFeedback,
    ]
  );

  const removeGarment = useCallback(
    async (id: string): Promise<void> => {
      await deleteGarment(id);
      seenCombinationKeysRef.current = seenCombinationKeysRef.current.filter(
        (key) => !key.split("|").includes(id)
      );
      await Promise.all([
        refreshWardrobe(),
        refreshRecommendations(),
        refreshSavedOutfits(),
        refreshFeedback(),
      ]);
    },
    [
      refreshWardrobe,
      refreshRecommendations,
      refreshSavedOutfits,
      refreshFeedback,
    ]
  );

  const toggleSaveOutfit = useCallback(
    async (outfitId: string): Promise<void> => {
      const isCurrentlySaved = state.savedOutfits.some(
        (item) => item.id === outfitId
      );
      if (isCurrentlySaved) {
        await unsaveOutfit(outfitId);
      } else {
        await saveOutfit(outfitId);
      }
      await refreshSavedOutfits();
    },
    [state.savedOutfits, refreshSavedOutfits]
  );

  const removeSavedOutfit = useCallback(
    async (outfitId: string): Promise<void> => {
      await unsaveOutfit(outfitId);
      await refreshSavedOutfits();
    },
    [refreshSavedOutfits]
  );

  const setOutfitFeedback = useCallback(
    async (outfitId: string, feedback: FeedbackState): Promise<void> => {
      if (feedback === null) {
        await deleteFeedback(outfitId);
      } else {
        await upsertFeedback(outfitId, feedback);
      }
      await refreshFeedback();
    },
    [refreshFeedback]
  );

  const resetFeedbackHistory = useCallback(async (): Promise<void> => {
    const seq = ++recommendationsSeqRef.current;
    generateInFlightRef.current = null;
    generateInFlightTokenRef.current = null;
    refreshRecommendationsAbortRef.current?.abort();
    await resetAllFeedback();
    seenCombinationKeysRef.current = [];
    await refreshFeedback();
    if (seq !== recommendationsSeqRef.current) return;
    dispatch({ type: "RECOMMENDATIONS_GENERATE_START" });
    try {
      const result = await generateRecommendations({
        topK: 4,
        seenCombinationKeys: [],
        recentCombinationKeys: [],
        diversify: true,
      });
      if (seq === recommendationsSeqRef.current) {
        dispatch({ type: "RECOMMENDATIONS_LOAD_SUCCESS", payload: result });
      }
    } catch {
      if (seq === recommendationsSeqRef.current) {
        await refreshRecommendations();
      }
    }
  }, [refreshFeedback, refreshRecommendations]);

  const updatePreferences = useCallback(
    async (next: UserPreferences): Promise<UserPreferences> => {
      const saved = await updatePreferencesApi(next);
      dispatch({ type: "PREFERENCES_LOAD_SUCCESS", payload: saved });
      return saved;
    },
    []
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

    const resolvedRecommendations: RecommendationResult = {
      ...state.recommendations,
      featured: state.recommendations.featured
        ? resolveOutfitGarments(state.recommendations.featured, garmentMap)
        : null,
      alternatives: state.recommendations.alternatives.map((outfit) =>
        resolveOutfitGarments(outfit, garmentMap)
      ),
    };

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

      recommendations: resolvedRecommendations,
      isLoadingRecommendations: state.isLoadingRecommendations,
      isGeneratingRecommendations: state.isGeneratingRecommendations,
      recommendationsError: state.recommendationsError,
      refreshRecommendations: () => refreshRecommendations(),
      generateOutfits,

      savedOutfits: resolvedSavedOutfits,
      savedOutfitIds,
      savedOutfitsTotal: state.savedOutfitsTotal,
      savedOutfitsVersion: state.savedOutfitsVersion,
      isLoadingSavedOutfits: state.isLoadingSavedOutfits,
      savedOutfitsError: state.savedOutfitsError,
      refreshSavedOutfits: () => refreshSavedOutfits(),
      toggleSaveOutfit,
      removeSavedOutfit,

      outfitFeedback: state.outfitFeedback,
      likedOutfits: resolvedLikedOutfits,
      isLoadingFeedback: state.isLoadingFeedback,
      feedbackError: state.feedbackError,
      refreshFeedback: () => refreshFeedback(),
      setOutfitFeedback,
      resetFeedbackHistory,

      preferences: state.preferences,
      isLoadingPreferences: state.isLoadingPreferences,
      preferencesError: state.preferencesError,
      refreshPreferences: () => refreshPreferences(),
      updatePreferences,
    };
  }, [
    state,
    refreshWardrobe,
    confirmGarment,
    updateGarment,
    removeGarment,
    refreshRecommendations,
    generateOutfits,
    refreshSavedOutfits,
    toggleSaveOutfit,
    removeSavedOutfit,
    refreshFeedback,
    setOutfitFeedback,
    resetFeedbackHistory,
    refreshPreferences,
    updatePreferences,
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
