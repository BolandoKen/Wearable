"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Flash, type JiggiconHandle } from "jiggicons-react";
import { Button } from "@/components/Button";
import {
  FeaturedOutfitSkeleton,
  GarmentCardSkeleton,
} from "@/components/CardSkeletons";
import { FeaturedOutfit } from "@/components/FeaturedOutfit";
import { GarmentCard } from "@/components/GarmentCard";
import { OutfitDetail } from "@/components/OutfitDetail";
import { SavedOutfitPreview } from "@/components/SavedOutfitPreview";
import { WardrobeSummary } from "@/components/WardrobeSummary";
import { LOCAL_USER_PROFILE } from "@/constants/user";
import { useWardrobe } from "@/context/WardrobeContext";
import { AppShell } from "@/layouts/AppShell";
import { getErrorMessage } from "@/services/apiClient";
import styles from "./page.module.css";

export default function OverviewPage() {
  const router = useRouter();
  const {
    recentGarments,
    wardrobeStats,
    isLoadingWardrobe,
    wardrobeError,
    refreshWardrobe,
    recommendations,
    isLoadingRecommendations,
    isGeneratingRecommendations,
    recommendationsError,
    refreshRecommendations,
    generateOutfits,
    savedOutfits,
    savedOutfitIds,
    outfitFeedback,
    toggleSaveOutfit,
    setOutfitFeedback,
  } = useWardrobe();

  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const noticeTimeoutRef = useRef<number | null>(null);
  const generateFlashRef = useRef<JiggiconHandle>(null);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current !== null) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const showNotice = (message: string) => {
    setFeedbackNotice(message);
    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setFeedbackNotice(null);
      noticeTimeoutRef.current = null;
    }, 4000);
  };

  const featuredOutfit = recommendations.featured;
  const isFeaturedSaved = featuredOutfit
    ? savedOutfitIds.includes(featuredOutfit.id)
    : false;
  const featuredFeedback = featuredOutfit
    ? (outfitFeedback[featuredOutfit.id] ?? null)
    : null;

  const handleGenerateOutfit = async (navigateToRecommendations = false) => {
    if (isGeneratingRecommendations) return;
    setActionError(null);
    try {
      await generateOutfits();
      if (navigateToRecommendations) {
        router.push("/recommendations");
      }
    } catch (error) {
      setActionError(
        getErrorMessage(error, "Unable to generate outfit recommendations.")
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

  const handleFeedback = async (
    outfitId: string,
    next: "like" | "dislike" | null
  ) => {
    setActionError(null);
    try {
      await setOutfitFeedback(outfitId, next);
      if (next === "like") {
        showNotice(
          "Liked. Click Generate Outfits when you’re ready for new combinations."
        );
      } else if (next === "dislike") {
        showNotice(
          "Disliked. Click Generate Outfits when you’re ready for new combinations."
        );
      } else {
        showNotice("Feedback removed.");
      }
    } catch (error) {
      setActionError(
        getErrorMessage(error, "Unable to update outfit feedback.")
      );
    }
  };

  return (
    <AppShell
      activeNav="overview"
      userName={LOCAL_USER_PROFILE.fullName}
      accountLabel={LOCAL_USER_PROFILE.accountLabel}
    >
      <header className={styles.pageHeader}>
        <div className={styles.greeting}>
          <p className={styles.eyebrow}>YOUR EVERYDAY, RECONSIDERED</p>
          <h1 className={styles.headline}>
            Good morning, {LOCAL_USER_PROFILE.firstName}.
          </h1>
          <p className={styles.subheadline}>
            Fresh combinations. Already in your wardrobe.
          </p>
        </div>
        <div className={styles.headerAction}>
          <Button
            variant="primary"
            className={styles.generateButton}
            disabled={isGeneratingRecommendations}
            onClick={() => {
              generateFlashRef.current?.play();
              void handleGenerateOutfit(true);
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

      {actionError && (
        <div className={styles.statusBox} role="alert">
          <p className={styles.statusText}>{actionError}</p>
          <Button variant="secondary" onClick={() => setActionError(null)}>
            Dismiss
          </Button>
        </div>
      )}

      <section className={styles.section} aria-labelledby="today-outfit-heading">
        <div className={styles.sectionHeader}>
          <h2 id="today-outfit-heading" className={styles.sectionTitle}>
            An outfit for today
          </h2>
          <Link
            href="/recommendations"
            className={`${styles.sectionLink} ${styles.desktopLink}`}
          >
            View recommendations →
          </Link>
        </div>

        {recommendationsError ? (
          <div className={styles.statusBox} role="alert">
            <p className={styles.statusText}>{recommendationsError}</p>
            <Button
              variant="secondary"
              onClick={() => void refreshRecommendations()}
            >
              Retry
            </Button>
          </div>
        ) : isLoadingRecommendations || isGeneratingRecommendations ? (
          <div
            aria-busy="true"
            aria-label={
              isGeneratingRecommendations
                ? "Generating outfit recommendations"
                : "Loading today’s outfit"
            }
          >
            <FeaturedOutfitSkeleton />
          </div>
        ) : !featuredOutfit ? (
          <div className={styles.statusBox}>
            <p className={styles.statusText}>
              {recommendations.missingCategories.length > 0
                ? `Add at least one item in ${recommendations.missingCategories.join(", ")} to generate an outfit for today.`
                : recommendations.excludedFeedbackCount > 0
                  ? "You’ve reviewed all current outfit combinations. Add more garments or reset feedback in Preferences to discover new outfits."
                  : "No ranked outfit is generated yet from your current wardrobe."}
            </p>
            {recommendations.missingCategories.length > 0 ? (
              <Button
                variant="secondary"
                onClick={() => router.push("/wardrobe")}
              >
                Go to My Wardrobe
              </Button>
            ) : recommendations.excludedFeedbackCount > 0 ? (
              <Button
                variant="secondary"
                onClick={() => router.push("/preferences")}
              >
                Go to Preferences
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={isGeneratingRecommendations}
                onClick={() => void handleGenerateOutfit(false)}
              >
                <Flash
                  size={16}
                  variant="outline"
                  animate="hover"
                  sound={false}
                />
                <span>
                  {isGeneratingRecommendations
                    ? "Generating…"
                    : "Generate Outfits"}
                </span>
              </Button>
            )}
          </div>
        ) : (
          <FeaturedOutfit
            outfit={featuredOutfit}
            isSaved={isFeaturedSaved}
            onViewOutfit={() => setIsDetailOpen(true)}
            onToggleSave={() => void handleToggleSave(featuredOutfit.id)}
          />
        )}

        <Link
          href="/recommendations"
          className={`${styles.sectionLink} ${styles.mobileLink}`}
        >
          View recommendations →
        </Link>
      </section>

      <section className={styles.section} aria-labelledby="recent-added-heading">
        <div className={styles.sectionHeader}>
          <h2 id="recent-added-heading" className={styles.sectionTitle}>
            Recently added
          </h2>
          <Link
            href="/wardrobe"
            className={`${styles.sectionLink} ${styles.desktopLink}`}
          >
            View wardrobe →
          </Link>
        </div>

        {wardrobeError && recentGarments.length === 0 ? (
          <div className={styles.statusBox} role="alert">
            <p className={styles.statusText}>{wardrobeError}</p>
            <Button variant="secondary" onClick={() => void refreshWardrobe()}>
              Retry
            </Button>
          </div>
        ) : isLoadingWardrobe && recentGarments.length === 0 ? (
          <div
            className={styles.recentGrid}
            aria-busy="true"
            aria-label="Loading recent garments"
          >
            {Array.from({ length: 5 }, (_, index) => (
              <GarmentCardSkeleton key={index} />
            ))}
          </div>
        ) : recentGarments.length === 0 ? (
          <div className={styles.statusBox}>
            <p className={styles.statusText}>
              Your wardrobe is empty. Add clothing to see recent pieces here.
            </p>
            <Button
              variant="secondary"
              onClick={() => router.push("/wardrobe")}
            >
              Go to My Wardrobe
            </Button>
          </div>
        ) : (
          <div className={styles.recentGrid}>
            {recentGarments.map((garment, index) => (
              <GarmentCard
                key={garment.id}
                garment={garment}
                animationIndex={index}
              />
            ))}
          </div>
        )}

        <Link
          href="/wardrobe"
          className={`${styles.sectionLink} ${styles.mobileLink}`}
        >
          View wardrobe →
        </Link>
      </section>

      <div className={styles.summaryRow}>
        <WardrobeSummary stats={wardrobeStats} />
        <SavedOutfitPreview savedOutfits={savedOutfits} />
      </div>

      <OutfitDetail
        outfit={featuredOutfit}
        isOpen={isDetailOpen}
        isSaved={isFeaturedSaved}
        feedback={featuredFeedback}
        onClose={() => setIsDetailOpen(false)}
        onToggleSave={() => {
          if (featuredOutfit) {
            void handleToggleSave(featuredOutfit.id);
          }
        }}
        onFeedbackChange={(next) => {
          if (featuredOutfit) {
            void handleFeedback(featuredOutfit.id, next);
          }
        }}
      />
    </AppShell>
  );
}
