"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Plus, Search } from "lucide-react";
import {
  AddClothingModal,
  type AddClothingPayload,
} from "@/components/AddClothingModal";
import { Button } from "@/components/Button";
import { GarmentCardSkeleton } from "@/components/CardSkeletons";
import { GarmentCard } from "@/components/GarmentCard";
import { useWardrobe } from "@/context/WardrobeContext";
import { AppShell } from "@/layouts/AppShell";
import { LOCAL_USER_PROFILE } from "@/constants/user";
import { getErrorMessage, isAbortError } from "@/services/apiClient";
import { listGarments } from "@/services/wardrobe";
import type {
  Garment,
  GarmentCategory,
  WardrobeSortOption,
} from "@/types/wardrobe";
import { DISPLAY_CATEGORIES } from "@/utils/categories";
import styles from "./page.module.css";

const ITEMS_PER_PAGE = 10;

type CategoryFilter = "All" | GarmentCategory;

export default function WardrobePage() {
  const {
    categoryCounts,
    wardrobeStats,
    wardrobeVersion,
    wardrobeError,
    refreshWardrobe,
    confirmGarment,
    updateGarment,
    removeGarment,
  } = useWardrobe();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("All");
  const [sortBy, setSortBy] = useState<WardrobeSortOption>("recent");
  const [currentPage, setCurrentPage] = useState(1);

  const [items, setItems] = useState<Garment[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadedQueryKey, setLoadedQueryKey] = useState<string>("");
  const [listError, setListError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGarment, setEditingGarment] = useState<Garment | null>(null);

  const currentQueryKey = `${searchQuery}|${selectedCategory}|${sortBy}|${currentPage}|${wardrobeVersion}`;
  const isLoadingList = loadedQueryKey !== currentQueryKey && listError === null;

  const runWardrobeQuery = useCallback(
    (queryKey: string, signal?: AbortSignal) => {
      return listGarments(
        {
          search: searchQuery,
          category: selectedCategory,
          sort: sortBy,
          page: currentPage,
          pageSize: ITEMS_PER_PAGE,
        },
        signal
      ).then(
        (result) => {
          const safeTotalPages = Math.max(1, result.totalPages);
          if (currentPage > safeTotalPages && result.total > 0) {
            setCurrentPage(safeTotalPages);
            return;
          }

          setItems(result.items);
          setTotalItems(result.total);
          setTotalPages(safeTotalPages);
          setListError(null);
          setLoadedQueryKey(queryKey);
        },
        (error) => {
          if (isAbortError(error)) {
            return;
          }
          setListError(
            getErrorMessage(
              error,
              "Unable to load garments from the Wearable backend."
            )
          );
          setLoadedQueryKey(queryKey);
        }
      );
    },
    [searchQuery, selectedCategory, sortBy, currentPage]
  );

  useEffect(() => {
    const controller = new AbortController();
    void runWardrobeQuery(currentQueryKey, controller.signal);
    return () => controller.abort();
  }, [runWardrobeQuery, currentQueryKey]);

  const safePage = Math.min(currentPage, totalPages);
  const rangeStart = totalItems === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(safePage * ITEMS_PER_PAGE, totalItems);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || selectedCategory !== "All";
  const effectiveError = listError ?? wardrobeError;

  const handleOpenAdd = () => {
    setActionError(null);
    setEditingGarment(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (garment: Garment) => {
    setActionError(null);
    setEditingGarment(garment);
    setIsModalOpen(true);
  };

  const handleRemoveGarment = async (target: Garment) => {
    setActionError(null);
    try {
      await removeGarment(target.id);
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          `Unable to remove "${target.name}". Please try again.`
        )
      );
    }
  };

  const handleModalSubmit = async (payload: AddClothingPayload) => {
    setActionError(null);
    if (payload.id) {
      await updateGarment({
        id: payload.id,
        name: payload.name,
        category: payload.category,
        imageFile: payload.imageFile,
      });
    } else {
      if (!payload.uploadId) {
        throw new Error("Please wait for image classification before saving.");
      }
      await confirmGarment({
        uploadId: payload.uploadId,
        name: payload.name,
        category: payload.category,
        mlCategory: payload.mlCategory,
      });
      setCurrentPage(1);
    }
  };

  const handleRetry = () => {
    setActionError(null);
    setListError(null);
    void refreshWardrobe();
    void runWardrobeQuery(currentQueryKey);
  };

  return (
    <AppShell
      activeNav="wardrobe"
      userName={LOCAL_USER_PROFILE.fullName}
      accountLabel={LOCAL_USER_PROFILE.accountLabel}
    >
      <header className={styles.pageHeader}>
        <div className={styles.headingGroup}>
          <p className={styles.eyebrow}>YOUR COLLECTION</p>
          <h1 className={styles.headline}>My Wardrobe</h1>
          <p className={styles.subheadline}>
            Everything you own. All in one place.
          </p>
        </div>
        <div className={styles.headerAction}>
          <Button
            variant="primary"
            className={styles.addButton}
            onClick={handleOpenAdd}
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Add Clothing</span>
          </Button>
        </div>
      </header>

      <section className={styles.controls} aria-label="Wardrobe filters">
        <div className={styles.searchSortRow}>
          <div className={styles.searchWrapper}>
            <Search
              size={16}
              strokeWidth={1.6}
              className={styles.searchIcon}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by name, category or color…"
              aria-label="Search garments"
              className={styles.searchInput}
            />
          </div>

          <div className={styles.sortWrapper}>
            <select
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value as WardrobeSortOption);
                setCurrentPage(1);
              }}
              aria-label="Sort garments"
              className={styles.sortSelect}
            >
              <option value="recent">Sort: Recently added</option>
              <option value="oldest">Sort: Oldest first</option>
              <option value="name-asc">Sort: Name (A–Z)</option>
              <option value="name-desc">Sort: Name (Z–A)</option>
            </select>
            <ChevronDown
              size={16}
              strokeWidth={1.6}
              className={styles.sortIcon}
              aria-hidden="true"
            />
          </div>
        </div>

        <div
          className={styles.categoryFilters}
          role="group"
          aria-label="Filter by category"
        >
          <button
            type="button"
            className={`${styles.filterChip} ${
              selectedCategory === "All" ? styles.filterChipActive : ""
            }`}
            aria-pressed={selectedCategory === "All"}
            onClick={() => {
              setSelectedCategory("All");
              setCurrentPage(1);
            }}
          >
            All · {wardrobeStats.totalGarments}
          </button>
          {DISPLAY_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className={`${styles.filterChip} ${
                selectedCategory === category ? styles.filterChipActive : ""
              }`}
              aria-pressed={selectedCategory === category}
              onClick={() => {
                setSelectedCategory(category);
                setCurrentPage(1);
              }}
            >
              {category} · {categoryCounts[category] ?? 0}
            </button>
          ))}
        </div>
      </section>

      {actionError && (
        <div className={styles.errorBanner} role="alert">
          <span>{actionError}</span>
          <Button variant="secondary" onClick={() => setActionError(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {effectiveError ? (
        <div className={styles.emptyState} role="alert">
          <p className={styles.emptyTitle}>{effectiveError}</p>
          <Button variant="secondary" onClick={handleRetry}>
            Retry
          </Button>
        </div>
      ) : isLoadingList && items.length === 0 ? (
        <section
          className={styles.garmentGrid}
          aria-label="Loading wardrobe garments"
          aria-busy="true"
        >
          {Array.from({ length: ITEMS_PER_PAGE }, (_, index) => (
            <GarmentCardSkeleton key={index} imageHeightVariant="wardrobe" />
          ))}
        </section>
      ) : items.length === 0 ? (
        hasActiveFilters ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>No garments match your filters.</p>
            <Button
              variant="secondary"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("All");
                setCurrentPage(1);
              }}
            >
              Clear filters
            </Button>
          </div>
        ) : (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>
              Your wardrobe is empty. Add your first garment to get started.
            </p>
            <Button variant="primary" onClick={handleOpenAdd}>
              Add Clothing
            </Button>
          </div>
        )
      ) : (
        <section
          className={styles.garmentGrid}
          aria-label="Wardrobe garments"
          aria-busy={isLoadingList}
        >
          {items.map((garment, index) => (
            <GarmentCard
              key={garment.id}
              garment={garment}
              metaMode="category"
              imageHeightVariant="wardrobe"
              showMenu
              animationIndex={index}
              onEditGarment={handleOpenEdit}
              onRemoveGarment={(target) => void handleRemoveGarment(target)}
            />
          ))}
        </section>
      )}

      <nav className={styles.pagination} aria-label="Wardrobe pagination">
        <p className={styles.paginationSummary}>
          {totalItems === 0
            ? "Showing 0 garments"
            : `Showing ${rangeStart}–${rangeEnd} of ${totalItems} garments`}
        </p>

        {totalPages > 1 && (
          <div className={styles.pageControls}>
            {safePage > 1 && (
              <button
                type="button"
                className={styles.pageButton}
                onClick={() => setCurrentPage(safePage - 1)}
              >
                ← Prev
              </button>
            )}
            {Array.from({ length: totalPages }, (_, index) => index + 1).map(
              (page) => (
                <button
                  key={page}
                  type="button"
                  className={`${styles.pageButton} ${
                    page === safePage ? styles.pageButtonActive : ""
                  }`}
                  aria-current={page === safePage ? "page" : undefined}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              )
            )}
            {safePage < totalPages && (
              <button
                type="button"
                className={styles.pageButton}
                onClick={() => setCurrentPage(safePage + 1)}
              >
                Next →
              </button>
            )}
          </div>
        )}
      </nav>

      <AddClothingModal
        isOpen={isModalOpen}
        editingGarment={editingGarment}
        onClose={() => {
          setIsModalOpen(false);
          setEditingGarment(null);
        }}
        onSubmit={handleModalSubmit}
      />
    </AppShell>
  );
}
