"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Flash, type JiggiconHandle } from "jiggicons-react";
import { Button } from "@/components/Button";
import {
  FeaturedOutfitSkeleton,
  OutfitCardSkeleton,
} from "@/components/CardSkeletons";
import { FeaturedOutfit } from "@/components/FeaturedOutfit";
import { OutfitDetail } from "@/components/OutfitDetail";
import { OutfitRecommendationCard } from "@/components/OutfitRecommendationCard";
import { LOCAL_USER_PROFILE } from "@/constants/user";
import { useWardrobe } from "@/context/WardrobeContext";
import { AppShell } from "@/layouts/AppShell";
import { getErrorMessage } from "@/services/apiClient";
import type { FeedbackState, Outfit } from "@/types/wardrobe";
import styles from "./page.module.css";

export default function RecommendationsPage() {
  const {
    recommendations,
    isLoadingRecommendations,
    isGeneratingRecommendations,
    recommendationsError,
    refreshRecommendations,
    generateOutfits,
    savedOutfitIds,
    outfitFeedback,
    toggleSaveOutfit,
    setOutfitFeedback,
  } = useWardrobe();

  const [actionError, setActionError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [detailOutfitId, setDetailOutfitId] = useState<string | null>(null);
  const generateFlashRef = useRef<JiggiconHandle>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = (message: string) => {
    setFeedbackNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setFeedbackNotice(null);
      noticeTimerRef.current = null;
    }, 4000);
  };

  const handleGenerate = async () => {
    if (isGeneratingRecommendations) return;
    setActionError(null);
    setFeedbackNotice(null);
    try {
      await generateOutfits();
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          "Unable to generate outfit recommendations right now. Please try again."
        )
      );
    }
  };

  const handleToggleSave = async (outfitId: string) => {
    setActionError(null);
    try {
      await toggleSaveOutfit(outfitId);
    } catch (error) {
      setActionError(getErrorMessage(error, "Unable to update saved outfit."));
    }
  };

  const handleFeedback = async (outfitId: string, next: FeedbackState) => {
    setActionError(null);
    try {
      await setOutfitFeedback(outfitId, next);
      if (next === "like") {
        showNotice("Liked. Click Generate Outfits when you’re ready for new combinations.");
      } else if (next === "dislike") {
        showNotice("Disliked. Click Generate Outfits when you’re ready for new combinations.");
      } else {
        showNotice("Feedback removed.");
      }
    } catch (error) {
      setActionError(
        getErrorMessage(error, "Unable to save outfit feedback.")
      );
    }
  };

  const featured = recommendations.featured;
  const alternatives = recommendations.alternatives.slice(0, 3);
  const missingCategories = recommendations.missingCategories;

  const allDisplayed: Outfit[] = featured
    ? [featured, ...recommendations.alternatives]
    : [];
  const detailOutfit = detailOutfitId
    ? (allDisplayed.find((item) => item.id === detailOutfitId) ?? null)
    : null;

  const isBusy = isLoadingRecommendations || isGeneratingRecommendations;
  const effectiveError = actionError ?? recommendationsError;
  const hasPersonalizationActive = allDisplayed.some(
    (item) =>
      item.preferenceScore !== undefined &&
      item.preferenceScore !== null &&
      Math.abs(item.preferenceScore) > 1e-6
  );

  return (
    <AppShell
      activeNav="recommendations"
      userName={LOCAL_USER_PROFILE.fullName}
      accountLabel={LOCAL_USER_PROFILE.accountLabel}
    >
      <header className={styles.pageHeader}>
        <div className={styles.headingGroup}>
          <p className={styles.eyebrow}>THE DAILY EDIT</p>
          <h1 className={styles.headline}>Recommendations</h1>
          <p className={styles.subheadline}>
            New ways to wear what you already own.
          </p>
        </div>
        <div className={styles.headerAction}>
          <Button
            variant="primary"
            className={styles.generateButton}
            disabled={isBusy}
            onClick={() => {
              generateFlashRef.current?.play();
              void handleGenerate();
            }}
          >
            <Flash
              ref={generateFlashRef}
              size={16}
              variant="outline"
              animate="hover"
              sound={false}
            />
            <span>
              {isGeneratingRecommendations ? "Generating…" : "Generate Outfits"}
            </span>
          </Button>
        </div>
      </header>

      {feedbackNotice && (
        <div className={styles.noticeBar} role="status" aria-live="polite">
          <p className={styles.noticeText}>{feedbackNotice}</p>
        </div>
      )}

      {effectiveError ? (
        <div className={styles.stateBox} role="alert">
          <p className={styles.stateTitle}>{effectiveError}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setActionError(null);
              void refreshRecommendations();
            }}
          >
            Retry
          </Button>
        </div>
      ) : isBusy ? (
        <div
          aria-busy="true"
          aria-label={
            isGeneratingRecommendations
              ? "Scoring outfit combinations from your wardrobe"
              : "Loading outfit recommendations"
          }
        >
          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Picked for you</h2>
              <p className={styles.sectionMeta}>
                {isGeneratingRecommendations
                  ? "Scoring outfit combinations from your wardrobe…"
                  : "Loading outfit recommendations…"}
              </p>
            </div>
            <FeaturedOutfitSkeleton />
          </section>

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>More ways to wear it</h2>
            </div>
            <div className={styles.alternativesGrid}>
              {Array.from({ length: 3 }, (_, index) => (
                <OutfitCardSkeleton key={index} />
              ))}
            </div>
          </section>
        </div>
      ) : missingCategories.length > 0 || !featured ? (
        <div className={styles.stateBox}>
          <p className={styles.stateTitle}>
            {missingCategories.length > 0
              ? `Add at least one item in ${missingCategories.join(", ")} to generate outfits.`
              : recommendations.excludedFeedbackCount > 0
                ? "You’ve reviewed all available outfit combinations."
                : "No outfit recommendations generated yet."}
          </p>
          <p className={styles.stateSubtitle}>
            {missingCategories.length > 0
              ? "Each outfit combination requires one Top, one Bottom, and one pair of Shoes."
              : recommendations.excludedFeedbackCount > 0
                ? "Your liked and disliked outfits are saved in preference memory. Add more garments to discover new combinations, or reset feedback in Preferences."
                : "Each outfit combination requires one Top, one Bottom, and one pair of Shoes."}
          </p>
          {missingCategories.length > 0 ? (
            <Link href="/wardrobe" className={styles.wardrobeLink}>
              Go to My Wardrobe →
            </Link>
          ) : recommendations.excludedFeedbackCount > 0 ? (
            <Link href="/preferences" className={styles.wardrobeLink}>
              Manage feedback in Preferences →
            </Link>
          ) : (
            <Button variant="primary" onClick={() => void handleGenerate()}>
              <Flash
                size={16}
                variant="outline"
                animate="hover"
                sound={false}
              />
              <span>Generate Outfits</span>
            </Button>
          )}
        </div>
      ) : (
        <>
          <section
            className={styles.section}
            aria-labelledby="picked-for-you-heading"
          >
            <div className={styles.sectionHeader}>
              <h2 id="picked-for-you-heading" className={styles.sectionTitle}>
                Picked for you
              </h2>
              <p className={styles.sectionMeta}>
                {hasPersonalizationActive
                  ? "Based on your preferences."
                  : "Ranked from your wardrobe items"}
              </p>
            </div>

            <FeaturedOutfit
              outfit={featured}
              variant="recommendation"
              isSaved={savedOutfitIds.includes(featured.id)}
              feedback={outfitFeedback[featured.id] ?? null}
              onViewOutfit={() => setDetailOutfitId(featured.id)}
              onToggleSave={() => void handleToggleSave(featured.id)}
              onFeedbackChange={(next) =>
                void handleFeedback(featured.id, next)
              }
            />
          </section>

          {alternatives.length > 0 && (
            <section
              className={styles.section}
              aria-labelledby="alternatives-heading"
            >
              <div className={styles.sectionHeader}>
                <h2 id="alternatives-heading" className={styles.sectionTitle}>
                  More ways to wear it
                </h2>
                <p className={styles.sectionMeta}>
                  {alternatives.length}{" "}
                  {alternatives.length === 1 ? "alternative" : "alternatives"}
                </p>
              </div>

              <div className={styles.alternativesGrid}>
                {alternatives.map((outfit, index) => (
                  <OutfitRecommendationCard
                    key={outfit.id}
                    outfit={outfit}
                    isSaved={savedOutfitIds.includes(outfit.id)}
                    animationIndex={index}
                    onViewOutfit={() => setDetailOutfitId(outfit.id)}
                    onToggleSave={() => void handleToggleSave(outfit.id)}
                  />
                ))}
              </div>
            </section>
          )}

          <p className={styles.footerNote}>
            Outfits are scored from your wardrobe using the compatibility and
            ranking models, then adjusted by your liked and disliked outfit
            preference memory.
          </p>
        </>
      )}

      <OutfitDetail
        outfit={detailOutfit}
        isOpen={Boolean(detailOutfit)}
        isSaved={
          detailOutfit ? savedOutfitIds.includes(detailOutfit.id) : false
        }
        feedback={
          detailOutfit ? (outfitFeedback[detailOutfit.id] ?? null) : null
        }
        onClose={() => setDetailOutfitId(null)}
        onToggleSave={() => {
          if (detailOutfit) {
            void handleToggleSave(detailOutfit.id);
          }
        }}
        onFeedbackChange={(next) => {
          if (detailOutfit) {
            void handleFeedback(detailOutfit.id, next);
          }
        }}
      />
    </AppShell>
  );
}
