"use client";

import { useT } from "@/lib/i18n/client";
import { CheckboxRow, Input, Label, Select } from "@/components/ui/field";
import type { ListingFilters } from "@/lib/listing-filters";
import { PROPERTY_TYPES } from "@/lib/types";

interface FilterPanelProps {
  mode: "rent" | "buy";
  filters: ListingFilters;
  onChange: (next: ListingFilters) => void;
}

export function FilterPanel({ mode, filters, onChange }: FilterPanelProps) {
  const t = useT();

  function set<K extends keyof ListingFilters>(key: K, value: ListingFilters[K]) {
    onChange({ ...filters, [key]: value });
  }

  return (
    <div className="space-y-6 rounded-xl border border-border bg-white p-5">
      <div>
        <Label htmlFor="f-query">{t("filters.location")}</Label>
        <Input
          id="f-query"
          placeholder={t("filters.locationPlaceholder")}
          value={filters.query ?? ""}
          onChange={(e) => set("query", e.target.value)}
        />
      </div>

      <div>
        <Label>{t(mode === "rent" ? "filters.monthlyBudget" : "filters.priceRange")}</Label>
        <div className="flex gap-2">
          <Input
            type="number"
            min={0}
            placeholder={t("filters.min")}
            aria-label={t("filters.minPrice")}
            value={filters.priceMin ?? ""}
            onChange={(e) => set("priceMin", e.target.value ? Number(e.target.value) : undefined)}
          />
          <Input
            type="number"
            min={0}
            placeholder={t("filters.max")}
            aria-label={t("filters.maxPrice")}
            value={filters.priceMax ?? ""}
            onChange={(e) => set("priceMax", e.target.value ? Number(e.target.value) : undefined)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="f-beds">{t("filters.bedrooms")}</Label>
          <Select
            id="f-beds"
            value={filters.bedrooms ?? 0}
            onChange={(e) => set("bedrooms", Number(e.target.value))}
          >
            <option value={0}>{t("filters.any")}</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}+
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-baths">{t("filters.bathrooms")}</Label>
          <Select
            id="f-baths"
            value={filters.bathrooms ?? 0}
            onChange={(e) => set("bathrooms", Number(e.target.value))}
          >
            <option value={0}>{t("filters.any")}</option>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}+
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div>
        <Label htmlFor="f-type">{t("filters.propertyType")}</Label>
        <Select
          id="f-type"
          value={filters.propertyType ?? "any"}
          onChange={(e) => set("propertyType", e.target.value as ListingFilters["propertyType"])}
        >
          <option value="any">{t("filters.anyType")}</option>
          {PROPERTY_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`filters.type.${type}`)}
            </option>
          ))}
        </Select>
      </div>

      {mode === "rent" ? (
        <div>
          <Label htmlFor="f-avail">{t("filters.availableFrom")}</Label>
          <Input
            id="f-avail"
            type="date"
            value={filters.availableFrom ?? ""}
            onChange={(e) => set("availableFrom", e.target.value || undefined)}
          />
        </div>
      ) : null}

      {mode === "rent" ? (
        <div>
          <Label htmlFor="f-term">{t("filters.stayLength")}</Label>
          <Select
            id="f-term"
            value={filters.term ?? "any"}
            onChange={(e) => set("term", e.target.value as ListingFilters["term"])}
          >
            <option value="any">{t("filters.anyLength")}</option>
            <option value="short_term">{t("filters.shortTerm")}</option>
            <option value="medium_term">{t("filters.mediumTerm")}</option>
            <option value="long_term">{t("filters.longTerm")}</option>
          </Select>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label>{t("filters.features")}</Label>
        <div className="grid grid-cols-2 gap-2">
          <CheckboxRow
            id="f-pool"
            label={t("amenity.pool")}
            checked={Boolean(filters.pool)}
            onChange={(v) => set("pool", v)}
          />
          <CheckboxRow
            id="f-sea"
            label={t("filters.seaView")}
            checked={Boolean(filters.seaView)}
            onChange={(v) => set("seaView", v)}
          />
          <CheckboxRow
            id="f-garage"
            label={t("filters.garage")}
            checked={Boolean(filters.garage)}
            onChange={(v) => set("garage", v)}
          />
          {mode === "rent" ? (
            <>
              <CheckboxRow
                id="f-pets"
                label={t("filters.pets")}
                checked={Boolean(filters.petsAllowed)}
                onChange={(v) => set("petsAllowed", v)}
              />
              <CheckboxRow
                id="f-furnished"
                label={t("filters.furnished")}
                checked={Boolean(filters.furnished)}
                onChange={(v) => set("furnished", v)}
              />
            </>
          ) : (
            <>
              <CheckboxRow
                id="f-newbuild"
                label={t("filters.newBuild")}
                checked={Boolean(filters.newBuild)}
                onChange={(v) => set("newBuild", v)}
              />
              <CheckboxRow
                id="f-direct"
                label={t("filters.directOwner")}
                checked={Boolean(filters.directOwner)}
                onChange={(v) => set("directOwner", v)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
