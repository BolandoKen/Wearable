"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { FeaturedOutfit } from "@/components/FeaturedOutfit";
import { OutfitDetail } from "@/components/OutfitDetail";
import { OutfitRecommendationCard } from "@/components/OutfitRecommendationCard";
import { useWardrobe } from "@/context/WardrobeContext";
import { AppShell } from "@/layouts/AppShell";
import { MOCK_USER_PROFILE } from "@/mocks/overview";
import {
  fetchOutfitRecommendations,
  generateMockRecommendations,
  type RecommendationResult,
} from "@/services/recommendations";
import type { Outfit } from "@/types/wardrobe";
import styles from "./page.module.css";

export default function RecommendationsPage() {
  const {
    garments,
    savedOutfitIds,
    outfitFeedback,
    toggleSaveOutfit,
    setOutfitFeedback,
  } = useWardrobe();

  const [rotationSeed, setRotationSeed] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatedResult, setGeneratedResult] =
    useState<RecommendationResult | null>(null);
  const [detailOutfit, setDetailOutfit] = useState<Outfit | null>(null);

  const derivedResult = useMemo(
    () => generateMockRecommendations(garments, rotationSeed),
    [garments, rotationSeed]
  );

  const result = generatedResult ?? derivedResult;

  const handleGenerate = async () => {
    const nextSeed = rotationSeed + 1;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const next = await fetchOutfitRecommendations(garments, nextSeed);
      setRotationSeed(nextSeed);
      setGeneratedResult(next);
    } catch {
      setErrorMessage(
        "Unable to load outfit recommendations right now. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const featured = result.featured;
  const alternatives = result.alternatives;
  const missingCategories = result.missingCategories;

  return (
    <AppShell
      activeNav="recommendations"
      userName={MOCK_USER_PROFILE.fullName}
      accountLabel={MOCK_USER_PROFILE.accountLabel}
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
            disabled={isLoading}
            onClick={() => void handleGenerate()}
          >
            {isLoading ? "Generating…" : "Generate Outfits"}
          </Button>
        </div>
      </header>

      {errorMessage ? (
        <div className={styles.stateBox} role="alert">
          <p className={styles.stateTitle}>{errorMessage}</p>
          <Button variant="secondary" onClick={() => void handleGenerate()}>
            Retry
          </Button>
        </div>
      ) : isLoading ? (
        <div className={styles.stateBox} aria-busy="true">
          <p className={styles.stateTitle}>
            Preparing outfit recommendations from your wardrobe…
          </p>
        </div>
      ) : missingCategories.length > 0 || !featured ? (
        <div className={styles.stateBox}>
          <p className={styles.stateTitle}>
            {missingCategories.length > 0
              ? `Add at least one item in ${missingCategories.join(", ")} to generate outfits.`
              : "No outfit combinations could be generated from your current wardrobe."}
          </p>
          <p className={styles.stateSubtitle}>
            Each outfit combination currently requires one Top, one Bottom, and
            one pair of Shoes.
          </p>
          <Link href="/wardrobe" className={styles.wardrobeLink}>
            Go to My Wardrobe →
          </Link>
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
                Based on your wardrobe &amp; preferences
              </p>
            </div>

            <FeaturedOutfit
              outfit={featured}
              variant="recommendation"
              isSaved={savedOutfitIds.includes(featured.id)}
              feedback={outfitFeedback[featured.id] ?? null}
              onViewOutfit={() => setDetailOutfit(featured)}
              onToggleSave={() => toggleSaveOutfit(featured.id, featured)}
              onFeedbackChange={(next) =>
                setOutfitFeedback(featured.id, next, featured)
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
                {alternatives.map((outfit) => (
                  <OutfitRecommendationCard
                    key={outfit.id}
                    outfit={outfit}
                    isSaved={savedOutfitIds.includes(outfit.id)}
                    onViewOutfit={() => setDetailOutfit(outfit)}
                    onToggleSave={() => toggleSaveOutfit(outfit.id, outfit)}
                  />
                ))}
              </div>
            </section>
          )}

          <p className={styles.footerNote}>
            Placeholder recommendations from your local wardrobe state. Likes
            and dislikes are stored in temporary UI state until backend
            integration.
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
        onClose={() => setDetailOutfit(null)}
        onToggleSave={() => {
          if (detailOutfit) toggleSaveOutfit(detailOutfit.id, detailOutfit);
        }}
        onFeedbackChange={(next) => {
          if (detailOutfit)
            setOutfitFeedback(detailOutfit.id, next, detailOutfit);
        }}
      />
    </AppShell>
  );
}
