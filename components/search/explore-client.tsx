"use client";

import { rich } from "@/components/t";
import { FilterPanel } from "@/components/search/filter-panel";
import { CriteriaResults, SurroundingsFilter } from "@/components/search/surroundings-filter";
import { hasPosition } from "@/components/map/results-map";
import { ListingCard } from "@/components/listing-card";
import { Select } from "@/components/ui/field";
import { evaluateCriteria, overall, type NearbyCriterion, type PlacesByCategory } from "@/lib/geo/nearby";
import { useT } from "@/lib/i18n/client";
import { applyFilters, sortListings, type ListingFilters, type SortOption } from "@/lib/listing-filters";
import type { Listing } from "@/lib/types";
import { List, Map as MapIcon, MapPinned } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

const ResultsMap = dynamic(() => import("@/components/map/results-map").then((m) => m.ResultsMap), { ssr: false });

/** Homes checked per request, and per search: the place lookup is a shared, fair-use service. */
const BATCH = 12;
const MAX_CHECKED = 48;

type ExploreMode = "all" | "rent" | "buy";

export function ExploreClient({ listings }: { listings: Listing[] }) {
  const [mode, setMode] = useState<ExploreMode>("all");
  const [filters, setFilters] = useState<ListingFilters>({});
  const [sort, setSort] = useState<SortOption>("recommended");

  const t = useT();
  const [view, setView] = useState<"list" | "map">("list");
  const [surroundings, setSurroundings] = useState(false);
  const [criteria, setCriteria] = useState<NearbyCriterion[]>([]);
  const [places, setPlaces] = useState<Record<string, PlacesByCategory>>({});
  const [checking, setChecking] = useState(false);
  const run = useRef(0);

  const scoped = useMemo(
    () => (mode === "all" ? listings : listings.filter((l) => l.mode === mode)),
    [listings, mode],
  );
  const filtered = useMemo(
    () => sortListings(applyFilters(scoped, filters), sort),
    [scoped, filters, sort],
  );

  /** Looks up only what isn't known yet, for homes that have a position. */
  async function check(next: NearbyCriterion[], homes: Listing[]) {
    const id = ++run.current;
    const categories = next.map((c) => c.category);
    const todo = homes
      .filter(hasPosition)
      .slice(0, MAX_CHECKED)
      .filter((l) => categories.some((c) => !places[l.id]?.[c]));
    if (categories.length === 0 || todo.length === 0) return;
    setChecking(true);
    for (let i = 0; i < todo.length && id === run.current; i += BATCH) {
      const points = todo.slice(i, i + BATCH).map((l) => ({ id: l.id, lat: l.latitude, lng: l.longitude }));
      const body = await fetch("/api/nearby", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ points, categories }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<{ places: Record<string, PlacesByCategory> }>) : null))
        .catch(() => null);
      if (id !== run.current) return;
      if (body) {
        setPlaces((prev) => {
          const merged = { ...prev };
          for (const [key, found] of Object.entries(body.places)) merged[key] = { ...merged[key], ...found };
          return merged;
        });
      }
    }
    if (id === run.current) setChecking(false);
  }

  function changeCriteria(next: NearbyCriterion[]) {
    setCriteria(next);
    void check(next, filtered);
  }

  const active = surroundings && criteria.length > 0;
  const evaluated = useMemo(
    () => new Map(active ? filtered.map((l) => [l.id, evaluateCriteria(places[l.id], criteria)]) : []),
    [active, filtered, places, criteria],
  );
  // A home that fails a criterion is out. One that couldn't be checked stays, after the matches, and says so.
  const results = useMemo(() => {
    if (!active) return filtered;
    const by = (want: string) => filtered.filter((l) => overall(evaluated.get(l.id) ?? []) === want);
    return [...by("match"), ...by("unknown")];
  }, [active, filtered, evaluated]);

  return (
    <div>
      <div className="border-b border-border bg-paper-2 py-10">
        <div className="container-page">
          <p className="eyebrow">{t("nav.explore")}</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink sm:text-4xl">
            {t("search.browseHomes")}
          </h1>
          <div className="mt-5 inline-flex rounded-lg border border-border bg-white p-1">
            {(["all", "rent", "buy"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  if (surroundings) void check(criteria, m === "all" ? listings : listings.filter((l) => l.mode === m));
                }}
                className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                  mode === m ? "bg-brand-900 text-paper" : "text-muted"
                }`}
              >
                {t(`search.mode.${m}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="container-page grid gap-8 py-8 lg:grid-cols-[280px_1fr] lg:py-12">
        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <FilterPanel
              mode={mode === "buy" ? "buy" : "rent"}
              filters={filters}
              onChange={(next) => {
                setFilters(next);
                if (surroundings) void check(criteria, applyFilters(scoped, next));
              }}
            />
          </div>
        </aside>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <p className="text-sm text-muted">
              {rich(t(results.length === 1 ? "search.found.one" : "search.found.other"), {
                n: <span className="font-semibold text-ink">{results.length}</span>,
              })}
            </p>
            <Select
              aria-label={t("filters.sortBy")}
              value={sort}
              onChange={(e) => setSort(e.target.value as SortOption)}
              className="w-auto"
            >
              <option value="recommended">{t("filters.recommended")}</option>
              <option value="total_cost">{t("filters.lowestCost")}</option>
              <option value="newest">{t("filters.newest")}</option>
            </Select>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={surroundings}
              onClick={() => setSurroundings((v) => !v)}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors ${surroundings ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border-strong bg-white text-ink hover:bg-paper-2"}`}
            >
              <MapPinned className="h-4 w-4" aria-hidden />
              {t("nearby.toggle")}
            </button>
            <div className="ms-auto inline-flex rounded-lg border border-border bg-white p-1" role="group" aria-label={t("map.view")}>
              {(["list", "map"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${view === v ? "bg-brand-900 text-paper" : "text-ink-2 hover:bg-paper-2"}`}
                >
                  {v === "list" ? <List className="h-4 w-4" aria-hidden /> : <MapIcon className="h-4 w-4" aria-hidden />}
                  {t(v === "list" ? "map.list" : "map.map")}
                </button>
              ))}
            </div>
          </div>
          {surroundings ? (
            <div className="mt-4">
              <SurroundingsFilter criteria={criteria} onChange={changeCriteria} />
              <p role="status" className="mt-2 min-h-5 text-sm text-muted">
                {checking ? t("nearby.checking") : active && filtered.length > MAX_CHECKED ? t("nearby.capped", { n: MAX_CHECKED }) : ""}
              </p>
            </div>
          ) : null}

          {listings.length === 0 ? (
            <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-paper-2 py-16 text-center">
              <p className="font-display text-lg font-semibold text-ink">{t("search.noneListed")}</p>
              <p className="max-w-sm text-sm text-muted">{t("search.beFirst")}</p>
              <Link href="/list-with-ai" className="text-sm font-medium text-brand-600 hover:text-brand-700">
                {t("home.listWith")}
              </Link>
            </div>
          ) : results.length === 0 ? (
            <div className="mt-6 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-paper-2 py-16 text-center">
              <p className="font-display text-lg font-semibold text-ink">{t("search.noMatch")}</p>
              <p className="max-w-sm text-sm text-muted">
                {t("search.widen")}
              </p>
            </div>
          ) : view === "map" ? (
            <div className="mt-6">
              <ResultsMap listings={results} />
            </div>
          ) : (
            <div className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {results.map((listing) => (
                <div key={listing.id}>
                  <ListingCard listing={listing} />
                  {active ? <CriteriaResults results={evaluated.get(listing.id) ?? []} /> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
