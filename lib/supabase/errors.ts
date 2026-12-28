import { translate } from "@/lib/i18n/core";
import { publishBlockerFromError } from "@/lib/listing-details";

/** A sentence a person can act on for a write the database refused (in `locale`, English by default). */
export function describeWriteError(error: { code?: string; message?: string } | null, locale = "en"): string {
  const blocker = publishBlockerFromError(error?.message);
  if (blocker) return translate(locale, `publish.blocked.${blocker}`);
  if (error?.code === "23514" && error.message?.includes("photo_limit")) {
    return translate(locale, "errors.photoLimit");
  }
  if (error?.code === "42501" && error.message?.includes("plan_required")) {
    return translate(locale, "staging.planRequired");
  }
  if (error?.code === "23514" && error.message?.includes("content_rejected")) {
    return translate(locale, "errors.contentRejected");
  }
  if (error?.code === "23514" && error.message?.includes("listing_limit")) {
    return translate(locale, "errors.listingLimit");
  }
  if (error?.code === "42501") {
    return translate(locale, "errors.notAllowed");
  }
  return translate(locale, "errors.generic");
}
