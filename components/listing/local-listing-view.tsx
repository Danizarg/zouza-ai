"use client";

import { useT } from "@/lib/i18n/client";
import { ListingDetail } from "@/components/listing/listing-detail";
import { buttonClasses } from "@/components/ui/button";
import { getLocalListing } from "@/lib/local-listings";
import { useClientSnapshot } from "@/lib/use-client-snapshot";
import Link from "next/link";

/** Looks a listing up in localStorage — used when the server couldn't find it (drafts published in mock mode). */
export function LocalListingView({ id }: { id: string }) {
  const listing = useClientSnapshot(() => getLocalListing(id), null);
  const t = useT();

  if (!listing) {
    return (
      <div className="container-page flex flex-col items-center gap-3 py-24 text-center">
        <h1 className="font-display text-2xl font-semibold text-ink">{t("detail.notFound")}</h1>
        <p className="max-w-sm text-muted">
          {t("detail.notFoundText")}
        </p>
        <Link href="/explore" className={buttonClasses("primary", "md")}>
          {t("search.browseHomes")}
        </Link>
      </div>
    );
  }

  return <ListingDetail listing={listing} reviews={[]} viewerId={null} />;
}
