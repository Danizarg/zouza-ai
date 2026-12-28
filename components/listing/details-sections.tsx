"use client";

import { MoveInTable } from "@/components/listing-editor/details-editor";
import { useLocale, useT } from "@/lib/i18n/client";
import { localeName } from "@/lib/i18n/core";
import {
  formatMoney,
  moveInBreakdown,
  normalizeAmenities,
  rentToOwnSummary,
  type Amenity,
} from "@/lib/listing-details";
import type { Listing } from "@/lib/types";
import { AlertTriangle, Users } from "lucide-react";

/**
 * What viewers see of the listing details. Only what the owner stated: an amenity without an
 * access answer shows as "not stated", never as a guess. Owners' words stay in their language.
 */

function OwnerText({ text, language }: { text: string; language?: string | null }) {
  const locale = useLocale();
  return (
    <p className="leading-relaxed whitespace-pre-line text-ink-2" lang={language ?? undefined} dir="auto">
      {text}
      {language && language !== locale ? <span className="sr-only"> ({localeName(language)})</span> : null}
    </p>
  );
}

export function OtherDetailsSection({ listing }: { listing: Listing }) {
  const t = useT();
  if (!listing.other_details?.trim()) return null;
  return (
    <section>
      <h2 className="font-display text-xl font-semibold text-ink">{t("otherDetails.title")}</h2>
      <div className="mt-3">
        <OwnerText text={listing.other_details} language={listing.source_language} />
      </div>
    </section>
  );
}

function amenityName(a: Amenity, t: (k: string) => string) {
  return a.kind === "other" ? a.label || t("amenity.other") : t(`amenity.${a.kind}`);
}

export function AmenitiesSection({ listing }: { listing: Listing }) {
  const t = useT();
  const locale = useLocale();
  const amenities = normalizeAmenities(listing.amenities ?? []);
  if (amenities.length === 0) return null;
  const currency = listing.currency ?? "EUR";
  return (
    <section>
      <h2 className="font-display text-xl font-semibold text-ink">{t("amenities.title")}</h2>
      <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
        {amenities.map((a, i) => (
          <li key={i} className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium text-ink">{amenityName(a, t)}</p>
              <p className="text-sm text-ink-2">{t(a.access ? `access.${a.access}` : "access.unknown")}</p>
            </div>
            {a.access_note ? <p className="mt-1 text-sm text-ink-2" dir="auto" lang={listing.source_language ?? undefined}>{a.access_note}</p> : null}
            {a.conditions ? <p className="mt-1 text-sm text-muted" dir="auto" lang={listing.source_language ?? undefined}>{a.conditions}</p> : null}
            {a.fee ? (
              <p className="mt-1 text-sm text-muted">
                {t("amenities.fee")}: {formatMoney(a.fee.amount, currency, locale)} {t(`fee.${a.fee.period}`)}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OccupancyLine({ listing }: { listing: Listing }) {
  const t = useT();
  if (!listing.max_occupants) return null;
  return (
    <span className="flex items-center gap-1.5 text-sm text-ink-2">
      <Users className="h-4 w-4" aria-hidden />
      {listing.max_occupants === 1 ? t("occupancy.displayOne") : t("occupancy.display", { n: listing.max_occupants })}
    </span>
  );
}

/** Itemised move-in costs and one total, or a plain "not stated" when the owner hasn't declared them. */
export function MoveInSection({ listing }: { listing: Listing }) {
  const t = useT();
  const locale = useLocale();
  if (!listing.rental_conditions_declared) {
    return <p className="py-2 text-sm text-muted">{t("moveIn.notDeclared")}</p>;
  }
  const currency = listing.currency ?? "EUR";
  const breakdown = moveInBreakdown({
    currency,
    rent: listing.price_monthly,
    utilities_monthly: listing.utilities_monthly,
    deposit: listing.deposit,
    advance_rent_months: listing.advance_rent_months,
    advance_includes_first_month: listing.advance_includes_first_month,
    upfront_charges: listing.upfront_charges,
    option_fee: listing.rent_to_own?.option_fee,
  });
  if (breakdown.problems.length > 0) return <p className="py-2 text-sm text-muted">{t("moveIn.notDeclared")}</p>;
  const monthly = (listing.price_monthly ?? 0) + (listing.utilities_monthly ?? 0);
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-ink">{t("moveIn.title")}</p>
      <MoveInTable breakdown={breakdown} locale={locale} />
      <p className="text-xs text-muted">{t("moveIn.monthly", { amount: formatMoney(monthly, currency, locale) })}</p>
      {listing.rental_conditions ? (
        <div className="pt-2">
          <p className="text-sm font-medium text-ink">{t("rental.conditions")}</p>
          <p className="mt-1 text-sm text-ink-2 whitespace-pre-line" dir="auto" lang={listing.source_language ?? undefined}>{listing.rental_conditions}</p>
        </div>
      ) : null}
    </div>
  );
}

export function RentToOwnSection({ listing }: { listing: Listing }) {
  const t = useT();
  const locale = useLocale();
  if (!listing.rent_to_own) return null;
  const s = rentToOwnSummary(listing.price_monthly, listing.rent_to_own);
  if (s.problems.length > 0) return null;
  const currency = listing.currency ?? "EUR";
  const m = (n: number) => formatMoney(n, currency, locale);
  return (
    <section>
      <h2 className="font-display text-xl font-semibold text-ink">{t("rto.title")}</h2>
      <dl className="mt-4 divide-y divide-border rounded-xl border border-border px-4 text-sm">
        <div className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{t("rto.monthlyRent")}</dt><dd className="font-medium">{m(s.monthly_rent)}</dd></div>
        <div className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{t("rto.monthlyCredit")}</dt><dd className="font-medium">{m(s.monthly_credit)}</dd></div>
        <div className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{t("rto.totalCredit", { months: s.term_months })}</dt><dd className="font-medium">{m(s.total_credit)}</dd></div>
        {s.option_fee ? (
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{t(s.option_fee_credited ? "rto.optionFeeLineCredited" : "rto.optionFeeLine")}</dt><dd className="font-medium">{m(s.option_fee)}</dd></div>
        ) : null}
        <div className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{t("rto.purchasePrice")}</dt><dd className="font-medium">{m(s.purchase_price)}</dd></div>
        <div className="flex justify-between gap-4 py-3"><dt className="font-semibold text-ink">{t("rto.remaining")}</dt><dd className="font-display text-lg font-semibold">{m(s.remaining_balance)}</dd></div>
      </dl>
      {listing.rent_to_own.conditions ? (
        <div className="mt-3">
          <p className="text-sm font-medium text-ink">{t("rto.conditions")}</p>
          <p className="mt-1 text-sm text-ink-2 whitespace-pre-line" dir="auto" lang={listing.source_language ?? undefined}>{listing.rent_to_own.conditions}</p>
        </div>
      ) : null}
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {t("rto.review")}
      </p>
    </section>
  );
}
