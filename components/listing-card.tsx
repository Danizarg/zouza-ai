"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { SaveButton } from "@/components/save-button";
import { Badge } from "@/components/ui/badge";
import { VerificationBadges } from "@/components/verification-badge";
import type { Listing } from "@/lib/types";
import { formatMoney } from "@/lib/listing-details";
import { formatPrice } from "@/lib/utils";
import { Bath, BedDouble, MapPin, MessageCircle, Ruler } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export function ListingCard({ listing }: { listing: Listing }) {
  const isRent = listing.mode === "rent";
  const price = isRent ? listing.price_monthly : listing.price_sale;
  const t = useT();
  const locale = useLocale();

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-white transition-all duration-300 hover:-translate-y-1 hover:border-brand-400 hover:shadow-[0_0_0_3px_rgba(215,56,23,0.14)]">
      <Link
        href={`/property/${listing.id}`}
        className="absolute inset-0 z-10"
        aria-label={listing.title}
      />
      <div className="relative aspect-[4/3] overflow-hidden bg-paper-2">
        <Image
          src={listing.images[0]}
          alt={listing.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute top-3 start-3 z-20 flex gap-1.5">
          <Badge tone="dark">{t(isRent ? (listing.rent_to_own ? "rto.badge" : "listing.forRent") : "listing.forSale")}</Badge>
          {listing.photos?.[0]?.kind === "virtually_staged" ? <Badge>{t("gallery.virtuallyStaged")}</Badge> : listing.photos?.[0]?.kind === "ai_redesigned" ? <Badge>{t("gallery.aiRedesigned")}</Badge> : null}
          {listing.new_build ? <Badge tone="brand">{t("filters.newBuild")}</Badge> : null}
        </div>
        <SaveButton listingId={listing.id} className="absolute top-3 end-3 z-20" />
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        {listing.match_reason ? (
          <p className="text-xs font-medium text-brand-700">{listing.match_reason}</p>
        ) : null}

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-xl font-semibold text-ink">
              {formatPrice(price ?? 0, locale)}
              {isRent ? (
                <span className="font-sans text-sm font-normal text-muted"> {t("listing.perMonth")}</span>
              ) : null}
            </p>
            {isRent ? (
              <p className="mt-0.5 text-xs text-muted">
                {listing.rental_conditions_declared && listing.total_move_in_cost
                  ? t("listing.totalAtMoveIn", { amount: formatMoney(listing.total_move_in_cost, listing.currency ?? "EUR", locale) })
                  : t("listing.askMoveIn")}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-muted">
                {t("listing.directNoCommission")}
              </p>
            )}
          </div>
        </div>

        <h3 className="font-sans text-sm leading-snug font-medium text-ink-2 rtl:text-right" dir="auto">
          {listing.title}
        </h3>

        <p className="flex items-center gap-1 text-xs text-muted">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {listing.address_area}, {listing.city}
        </p>

        <div className="flex items-center gap-4 text-xs text-muted">
          <span className="flex items-center gap-1">
            <BedDouble className="h-3.5 w-3.5" aria-hidden />
            {listing.bedrooms > 0 ? t("listing.bedShort", { n: listing.bedrooms }) : t("filters.type.studio")}
          </span>
          <span className="flex items-center gap-1">
            <Bath className="h-3.5 w-3.5" aria-hidden />
            {t("listing.bathShort", { n: listing.bathrooms })}
          </span>
          <span className="flex items-center gap-1">
            <Ruler className="h-3.5 w-3.5" aria-hidden />
            {listing.size_m2} m²
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <VerificationBadges listing={listing} compact />
          <Link
            href={`/property/${listing.id}#ai`}
            className="relative z-20 inline-flex shrink-0 items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink"
          >
            <MessageCircle className="h-3.5 w-3.5 group-hover:motion-safe:animate-pulse" aria-hidden />
            {t("nav.talk")}
          </Link>
        </div>
      </div>
    </article>
  );
}
