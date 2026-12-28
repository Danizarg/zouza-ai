"use client";

import {
  AmenitiesSection,
  MoveInSection,
  OccupancyLine,
  OtherDetailsSection,
  RentToOwnSection,
} from "@/components/listing/details-sections";
import { PriceBreakdown } from "@/components/price-breakdown";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { AlertTriangle } from "lucide-react";
import type { Listing } from "@/lib/types";
import { Bath, BedDouble, MapPin, Ruler } from "lucide-react";
import Image from "next/image";

export function StepPreview({
  listing,
  blockers,
  onBack,
  onEditDetails,
  onPublish,
  onSaveDraft,
  publishing,
}: {
  listing: Listing;
  /** Publish-check keys still open; publishing is off until there are none. */
  blockers: string[];
  onBack: () => void;
  onEditDetails: () => void;
  onPublish: () => void;
  onSaveDraft: () => void;
  publishing: "published" | "draft" | null;
}) {
  const t = useT();
  const isRent = listing.mode === "rent";
  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl">{t("wizard.previewTitle")}</h1>
      <p className="mt-2 text-muted">{t("wizard.previewHint")}</p>

      <div className="mt-8 overflow-hidden rounded-xl border border-border bg-white">
        <div className="grid gap-1 sm:grid-cols-4">
          <div className="relative aspect-[4/3] bg-paper-2 sm:col-span-2 sm:aspect-auto">
            {listing.images[0] ? (
              <Image src={listing.images[0]} alt={listing.title} fill className="object-cover" unoptimized />
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-1 sm:col-span-2">
            {listing.images.slice(1, 5).map((src, i) => (
              <div key={i} className="relative aspect-square bg-paper-2">
                <Image src={src} alt="" fill className="object-cover" unoptimized />
              </div>
            ))}
          </div>
        </div>

        <div className="p-6">
          <p className="flex items-center gap-1 text-sm text-muted">
            <MapPin className="h-4 w-4" aria-hidden />
            {listing.address_area}, {listing.city}, {listing.country}
          </p>
          <h2 className="mt-2 font-display text-2xl font-semibold text-ink rtl:text-right" dir="auto">{listing.title}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-5 text-sm text-muted">
            <span className="flex items-center gap-1"><BedDouble className="h-4 w-4" aria-hidden />{t("listing.bedShort", { n: listing.bedrooms })}</span>
            <span className="flex items-center gap-1"><Bath className="h-4 w-4" aria-hidden />{t("listing.bathShort", { n: listing.bathrooms })}</span>
            <span className="flex items-center gap-1"><Ruler className="h-4 w-4" aria-hidden />{listing.size_m2} m²</span>
            {isRent ? <OccupancyLine listing={listing} /> : null}
          </div>

          <p className="mt-5 leading-relaxed whitespace-pre-line text-ink-2" dir="auto">{listing.description}</p>

          <div className="mt-6 rounded-xl border border-border bg-paper-2 p-5">
            {isRent && listing.rental_conditions_declared ? <MoveInSection listing={listing} /> : <PriceBreakdown listing={listing} />}
          </div>

          <div className="mt-8 space-y-8">
            <AmenitiesSection listing={listing} />
            <OtherDetailsSection listing={listing} />
            {isRent ? <RentToOwnSection listing={listing} /> : null}
          </div>

          <ul className="mt-6 grid gap-2 sm:grid-cols-2">
            {listing.features.map((f) => (
              <li key={f} className="text-sm text-muted">— {f}</li>
            ))}
          </ul>
        </div>
      </div>

      {blockers.length > 0 ? (
        <div role="status" className="mt-8 rounded-xl border border-danger/30 bg-danger/5 p-5">
          <p className="flex items-center gap-2 font-medium text-ink">
            <AlertTriangle className="h-4 w-4 text-danger" aria-hidden />
            {t("publish.blocked.title")}
          </p>
          <ul className="mt-2 list-disc space-y-1 ps-6 text-sm text-ink-2">
            {blockers.map((b) => (
              <li key={b}>{t(`publish.blocked.${b}`)}</li>
            ))}
          </ul>
          <Button variant="outline" size="sm" className="mt-3" onClick={onEditDetails}>
            {t("listing.edit")}
          </Button>
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack} disabled={publishing !== null}>{t("common.back")}</Button>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onSaveDraft} disabled={publishing !== null}>
            {publishing === "draft" ? "…" : t("draft.save")}
          </Button>
          <Button onClick={onPublish} disabled={publishing !== null || blockers.length > 0}>
            {publishing === "published" ? t("wizard.publishing") : t("listing.publish")}
          </Button>
        </div>
      </div>
    </div>
  );
}
