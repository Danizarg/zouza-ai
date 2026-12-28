"use client";

import { Select } from "@/components/ui/field";
import { useLocale, useT } from "@/lib/i18n/client";
import { DISTANCE_CHOICES_KM, formatDistance, NEARBY_CATEGORIES, type CriterionResult, type NearbyCriterion } from "@/lib/geo/nearby";
import { cn } from "@/lib/utils";
import { Check, HelpCircle, X } from "lucide-react";

/** "Must be nearby": pick several kinds of place and how near each has to be. All must be met. */
export function SurroundingsFilter({ criteria, onChange }: { criteria: NearbyCriterion[]; onChange: (next: NearbyCriterion[]) => void }) {
  const t = useT();
  const locale = useLocale();
  return (
    <fieldset className="rounded-xl border border-border bg-white p-4">
      <legend className="px-1 text-sm font-semibold text-ink">{t("nearby.title")}</legend>
      <p className="text-sm text-muted">{t("nearby.hint")}</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {NEARBY_CATEGORIES.map((c) => {
          const current = criteria.find((x) => x.category === c);
          return (
            <li key={c} className={cn("flex items-center justify-between gap-2 rounded-lg border px-3", current ? "border-brand-500 bg-brand-50" : "border-border")}>
              <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  className="accent-brand-500"
                  checked={Boolean(current)}
                  onChange={(e) => onChange(e.target.checked ? [...criteria, { category: c, maxKm: 1 }] : criteria.filter((x) => x.category !== c))}
                />
                {t(`nearby.${c}`)}
              </label>
              {current ? (
                <Select
                  aria-label={t("nearby.within", { place: t(`nearby.${c}`) })}
                  value={current.maxKm}
                  onChange={(e) => onChange(criteria.map((x) => (x.category === c ? { ...x, maxKm: Number(e.target.value) } : x)))}
                  className="my-1 min-h-9 w-24 py-1"
                >
                  {DISTANCE_CHOICES_KM.map((km) => (
                    <option key={km} value={km}>
                      {formatDistance(km, locale)}
                    </option>
                  ))}
                </Select>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted">{t("nearby.straightNote")}</p>
    </fieldset>
  );
}

/** Which criteria a home meets, with the nearest place and its distance. */
export function CriteriaResults({ results }: { results: CriterionResult[] }) {
  const t = useT();
  const locale = useLocale();
  return (
    <ul className="mt-2 space-y-1 rounded-lg border border-border bg-white p-3 text-sm">
      {results.map((r) => {
        const Icon = r.met === null ? HelpCircle : r.met ? Check : X;
        return (
          <li key={r.category} className="flex items-start gap-2 text-ink-2">
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", r.met ? "text-success" : r.met === null ? "text-muted" : "text-danger")} aria-hidden />
            <span>
              <span className="font-medium text-ink">{t(`nearby.${r.category}`)}</span>
              {": "}
              {r.met === null
                ? t("nearby.unknown")
                : r.nearest
                  ? `${r.nearest.name || t(`nearby.${r.category}`)}, ${formatDistance(r.nearest.km, locale)}`
                  : t("nearby.none")}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
