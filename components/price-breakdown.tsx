"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import type { Listing } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

function Row({
  label,
  value,
  muted = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className={muted ? "text-sm text-muted" : "text-sm text-ink-2"}>{label}</dt>
      <dd className={muted ? "text-sm text-muted" : "text-sm font-medium text-ink"}>
        {value}
      </dd>
    </div>
  );
}

/**
 * The prices as listed. For a rental this is shown until the owner has confirmed every move-in cost,
 * so it gives no total; MoveInSection does once they have.
 */
export function PriceBreakdown({ listing }: { listing: Listing }) {
  const t = useT();
  const locale = useLocale();
  const money = (n: number) => formatPrice(n, locale);
  if (listing.mode === "rent") {
    return (
      <dl className="divide-y divide-border">
        <Row label={t("price.rent")} value={money(listing.price_monthly ?? 0)} />
        <Row
          label={t("price.utilities")}
          value={
            listing.utilities_monthly
              ? t("price.utilitiesValue", { amount: money(listing.utilities_monthly) })
              : t("price.paidSeparately")
          }
        />
        <Row label={t("price.deposit")} value={listing.deposit != null ? money(listing.deposit) : t("price.notStated")} muted={listing.deposit == null} />
        <Row label={t("price.zouzaFee")} value={t("price.neverAny")} />
        <p className="pt-3 text-xs leading-relaxed text-muted">
          {t("price.rentNote")}
        </p>
      </dl>
    );
  }

  return (
    <dl className="divide-y divide-border">
      <Row label={t("price.asking")} value={money(listing.price_sale ?? 0)} />
      {listing.owner_type === "agency" ? null : <Row label={t("price.commission")} value={t("price.noneDirect")} />}
      <Row label={t("price.zouzaFee")} value={t("price.neverAny")} />
      <Row
        label={t("price.taxes")}
        value={t("price.vary")}
        muted
      />
      <p className="pt-3 text-xs leading-relaxed text-muted">
        {t("price.saleNote")}
      </p>
    </dl>
  );
}
