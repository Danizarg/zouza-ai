"use client";

import { Badge } from "@/components/ui/badge";
import { useT } from "@/lib/i18n/client";
import type { Listing } from "@/lib/types";
import { daysAgo } from "@/lib/utils";
import { BadgeCheck, ShieldCheck } from "lucide-react";

export function VerificationBadges({
  listing,
  compact = false,
}: {
  listing: Listing;
  compact?: boolean;
}) {
  const t = useT();
  if (!listing.verified_owner && !listing.verified_property && !listing.verified_authorization) {
    return null;
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {listing.verified_owner ? (
        <Badge tone="success">
          <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
          {t("verify.badge.identity")}
        </Badge>
      ) : null}
      {listing.verified_property ? (
        <Badge tone="success">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          {t("verify.badge.ownership")}
        </Badge>
      ) : null}
      {listing.verified_authorization ? (
        <Badge tone="success">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          {t("verify.badge.authorization")}
        </Badge>
      ) : null}
      {!compact && listing.last_verified_at ? (
        <Badge tone="neutral">{t("verify.badge.checked", { days: daysAgo(listing.last_verified_at) })}</Badge>
      ) : null}
    </span>
  );
}
