"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Plus, Search } from "lucide-react";
import {
  AddClothingModal,
  type AddClothingPayload,
} from "@/components/AddClothingModal";
import { Button } from "@/components/Button";
import { GarmentCard } from "@/components/GarmentCard";
import { useWardrobe } from "@/context/WardrobeContext";
import { AppShell } from "@/layouts/AppShell";
import { MOCK_USER_PROFILE } from "@/mocks/overview";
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
    garments,
    categoryCounts,
    addGarment,
    updateGarment,
    removeGarment,
  } = useWardrobe();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("All");
  const [sortBy, setSortBy] = useState<WardrobeSortOption>("recent");
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGarment, setEditingGarment] = useState<Garment | null>(null);

  const filteredAndSorted = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = garments.filter((garment) => {
      if (
        selectedCategory !== "All" &&
        garment.category !== selectedCategory
      ) {
        return false;
      }
      if (!query) return true;
      return (
        garment.name.toLowerCase().includes(query) ||
        garment.category.toLowerCase().includes(query) ||
        garment.color.toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime()
          );
        case "name-asc":
          return a.name.localeCompare(b.name);
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "recent":
        default:
          return (
            new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
          );
      }
    });
  }, [garments, searchQuery, selectedCategory, sortBy]);

  const totalItems = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedGarments = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredAndSorted.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAndSorted, safePage]);

  const rangeStart = totalItems === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(safePage * ITEMS_PER_PAGE, totalItems);

  const handleOpenAdd = () => {
    setEditingGarment(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (garment: Garment) => {
    setEditingGarment(garment);
    setIsModalOpen(true);
  };

  const handleModalSubmit = (payload: AddClothingPayload) => {
    if (payload.id) {
      updateGarment({
        id: payload.id,
        name: payload.name,
        category: payload.category,
        imageUrl: payload.imageUrl,
      });
    } else {
      addGarment({
        name: payload.name,
        category: payload.category,
        imageUrl: payload.imageUrl,
      });
      setCurrentPage(1);
    }
  };

  return (
    <AppShell
      activeNav="wardrobe"
      userName={MOCK_USER_PROFILE.fullName}
      accountLabel={MOCK_USER_PROFILE.accountLabel}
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
            className={`${styles.filterChip} ${selectedCategory === "All" ? styles.filterChipActive : ""
              }`}
            aria-pressed={selectedCategory === "All"}
            onClick={() => {
              setSelectedCategory("All");
              setCurrentPage(1);
            }}
          >
            All · {garments.length}
          </button>
          {DISPLAY_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className={`${styles.filterChip} ${selectedCategory === category ? styles.filterChipActive : ""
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

      {paginatedGarments.length === 0 ? (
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
        <section
          className={styles.garmentGrid}
          aria-label="Wardrobe garments"
        >
          {paginatedGarments.map((garment) => (
            <GarmentCard
              key={garment.id}
              garment={garment}
              metaMode="category"
              imageHeightVariant="wardrobe"
              showMenu
              onEditGarment={handleOpenEdit}
              onRemoveGarment={(target) => removeGarment(target.id)}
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
                  className={`${styles.pageButton} ${page === safePage ? styles.pageButtonActive : ""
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

