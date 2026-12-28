"use client";

import { rich } from "@/components/t";
import { useLocale, useT } from "@/lib/i18n/client";
import { PropertyMap } from "@/components/map/property-map-lazy";
import { FloorPlanSection } from "@/components/floor-plan/section";
import { useListingTranslation } from "@/components/listing/translation";
import { AgentChat } from "@/components/listing/agent-chat";
import {
  AmenitiesSection,
  MoveInSection,
  OccupancyLine,
  OtherDetailsSection,
  RentToOwnSection,
} from "@/components/listing/details-sections";
import { ContactActions } from "@/components/listing/contact-actions";
import { Gallery } from "@/components/listing/gallery";
import { Reviews } from "@/components/listing/reviews";
import { PriceBreakdown } from "@/components/price-breakdown";
import { SaveButton } from "@/components/save-button";
import { Badge } from "@/components/ui/badge";
import { VerificationBadges } from "@/components/verification-badge";
import type { Listing, Review } from "@/lib/types";
import { formatDate, formatPrice } from "@/lib/utils";
import {
  Bath,
  BedDouble,
  Calendar,
  MapPin,
  PawPrint,
  Ruler,
  Waves,
} from "lucide-react";

export function ListingDetail({
  listing: original,
  reviews,
  viewerId,
}: {
  listing: Listing;
  reviews: Review[];
  /** The signed-in person, or null. */
  viewerId: string | null;
}) {
  // The owner's words, or their labelled translation. Everything else is the same either way.
  const { bar: translationBar, shown: listing } = useListingTranslation(original);
  const isRent = listing.mode === "rent";
  const t = useT();
  const locale = useLocale();

  return (
    <div className="container-page py-8 md:py-12">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-1 text-sm text-muted">
            <MapPin className="h-4 w-4" aria-hidden />
            {listing.address_area}, {listing.city}, {listing.country}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink sm:text-3xl rtl:text-right" dir="auto">
            {listing.title}
          </h1>
          {listing.ai_summary ? (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted rtl:text-right" dir="auto">{listing.ai_summary}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge tone="dark">{t(isRent ? (listing.rent_to_own ? "rto.badge" : "listing.forRent") : "listing.forSale")}</Badge>
          <SaveButton listingId={listing.id} className="static" />
        </div>
      </div>

      <Gallery images={listing.images} title={listing.title} photos={listing.photos} />

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-10">
          <section className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border pb-6">
            <span className="flex items-center gap-1.5 text-sm text-ink-2">
              <BedDouble className="h-4 w-4" aria-hidden />
              {listing.bedrooms > 0
                ? t(listing.bedrooms === 1 ? "detail.bedrooms.one" : "detail.bedrooms.other", { n: listing.bedrooms })
                : t("filters.type.studio")}
            </span>
            <span className="flex items-center gap-1.5 text-sm text-ink-2">
              <Bath className="h-4 w-4" aria-hidden />
              {t(listing.bathrooms === 1 ? "detail.bathrooms.one" : "detail.bathrooms.other", { n: listing.bathrooms })}
            </span>
            <span className="flex items-center gap-1.5 text-sm text-ink-2">
              <Ruler className="h-4 w-4" aria-hidden />
              {listing.size_m2} m²
            </span>
            {isRent ? <OccupancyLine listing={listing} /> : null}
            {listing.pets_allowed ? (
              <span className="flex items-center gap-1.5 text-sm text-ink-2">
                <PawPrint className="h-4 w-4" aria-hidden />
                {t("filters.pets")}
              </span>
            ) : null}
          </section>

          <section>
            <VerificationBadges listing={listing} />
            {listing.last_verified_at ? (
              <p className="mt-2 text-xs text-muted">
                {t("detail.lastVerified", { date: formatDate(listing.last_verified_at, locale) })}
              </p>
            ) : null}
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold text-ink">{t("detail.about")}</h2>
            {translationBar ? <div className="mt-3">{translationBar}</div> : null}
            <p className="mt-3 leading-relaxed whitespace-pre-line text-ink-2" dir="auto" lang={listing.source_language ?? undefined}>{listing.description}</p>
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold text-ink">{t("filters.features")}</h2>
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {listing.features.map((f) => (
                <li key={f} className="flex items-center gap-2 text-sm text-ink-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
          </section>

          <FloorPlanSection listing={listing} />
          <AmenitiesSection listing={listing} />
          <OtherDetailsSection listing={listing} />
          {isRent ? <RentToOwnSection listing={listing} /> : null}

          <section>
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
              <MapPin className="h-5 w-5 text-brand-600" aria-hidden />
              {t("filters.location")}
            </h2>
            {listing.distance_to_beach_min || listing.taxes_note ? (
              <ul className="mt-4 space-y-2 text-sm text-ink-2">
                {listing.distance_to_beach_min ? (
                  <li className="flex items-center gap-2">
                    <Waves className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                    {t(listing.distance_to_beach_min <= 12 ? "detail.beachWalk" : "detail.beachDrive", { n: listing.distance_to_beach_min })}
                  </li>
                ) : null}
                {listing.taxes_note ? <li>{listing.taxes_note}</li> : null}
              </ul>
            ) : null}
            {typeof listing.latitude === "number" && typeof listing.longitude === "number" ? (
              <PropertyMap
                lat={listing.latitude}
                lng={listing.longitude}
                approximate={listing.location_approximate !== false}
                label={formatPrice((isRent ? listing.price_monthly : listing.price_sale) ?? 0, locale)}
              />
            ) : null}
          </section>

          {isRent ? (
            <section>
              <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
                <Calendar className="h-5 w-5 text-brand-600" aria-hidden />
                {t("detail.availability")}
              </h2>
              <p className="mt-3 text-sm text-muted">
                {rich(t("detail.availableFrom"), {
                  date: (
                    <span className="font-medium text-ink">
                      {listing.available_from ? formatDate(listing.available_from, locale) : t("detail.now")}
                    </span>
                  ),
                })}
                {listing.minimum_stay ? ` · ${t("detail.minimumStay", { stay: listing.minimum_stay })}` : ""}
              </p>
            </section>
          ) : null}

          <section>
            <h2 className="font-display text-xl font-semibold text-ink">{t("detail.reviews")}</h2>
            <div className="mt-4">
              <Reviews reviews={reviews} rating={listing.rating} count={listing.review_count} />
            </div>
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <div id="ai" className="scroll-mt-24">
            <AgentChat listing={original} />
          </div>

          <div className="rounded-xl border border-border bg-white p-6">
            <p className="font-display text-2xl font-semibold text-ink">
              {formatPrice((isRent ? listing.price_monthly : listing.price_sale) ?? 0, locale)}
              {isRent ? <span className="font-sans text-sm font-normal text-muted"> {t("listing.perMonth")}</span> : null}
            </p>
            <div className="mt-4 border-t border-border pt-2">
              {isRent && listing.rental_conditions_declared ? (
                <MoveInSection listing={listing} />
              ) : (
                <PriceBreakdown listing={listing} />
              )}
            </div>
            <div className="mt-5">
              <ContactActions listing={original} viewerId={viewerId} />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
