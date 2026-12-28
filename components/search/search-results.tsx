"use client";

import { rich } from "@/components/t";
import { useT } from "@/lib/i18n/client";
import { FilterPanel } from "@/components/search/filter-panel";
import { ListingCard } from "@/components/listing-card";
import { Select } from "@/components/ui/field";
import { applyFilters, sortListings, type ListingFilters, type SortOption } from "@/lib/listing-filters";
import type { Listing } from "@/lib/types";
import { SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

const DEFAULT_FILTERS: ListingFilters = {};

export function SearchResults({
  mode,
  listings,
}: {
  mode: "rent" | "buy";
  listings: Listing[];
}) {
  const [filters, setFilters] = useState<ListingFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortOption>("recommended");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const t = useT();

  const results = useMemo(
    () => sortListings(applyFilters(listings, filters), sort),
    [listings, filters, sort],
  );

  return (
    <div className="container-page grid gap-8 py-8 lg:grid-cols-[280px_1fr] lg:py-12">
      <aside className="hidden lg:block">
        <div className="sticky top-24">
          <FilterPanel mode={mode} filters={filters} onChange={setFilters} />
        </div>
      </aside>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="text-sm text-muted">
              {rich(t(results.length === 1 ? "search.found.one" : "search.found.other"), {
                n: <span className="font-semibold text-ink">{results.length}</span>,
              })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-border bg-white px-3.5 py-2 text-sm font-medium text-ink-2 lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              {t("filters.title")}
            </button>
            <Select
              aria-label={t("filters.sortBy")}
              value={sort}
              onChange={(e) => setSort(e.target.value as SortOption)}
              className="w-auto"
            >
              <option value="recommended">{t("filters.recommended")}</option>
              <option value="total_cost">
                {t(mode === "rent" ? "filters.lowestMoveIn" : "filters.lowestPrice")}
              </option>
              <option value="newest">{t("filters.newest")}</option>
            </Select>
          </div>
        </div>

        {mobileFiltersOpen ? (
          <div className="fixed inset-0 z-50 flex flex-col bg-paper lg:hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-4">
              <p className="font-display text-lg font-semibold">{t("filters.title")}</p>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="text-sm font-medium text-brand-600"
              >
                {t("filters.done")}
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <FilterPanel mode={mode} filters={filters} onChange={setFilters} />
            </div>
          </div>
        ) : null}

        {results.length === 0 ? (
          <div className="mt-6 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-paper-2 py-16 text-center">
            <p className="font-display text-lg font-semibold text-ink">{t("search.noMatch")}</p>
            <p className="max-w-sm text-sm text-muted">
              {t("search.widen")}
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {results.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
