"use client";

import { translateListingAction, type TranslatedListing } from "@/app/actions";
import { useLocale, useT } from "@/lib/i18n/client";
import { localeName } from "@/lib/i18n/core";
import type { Listing } from "@/lib/types";
import { Languages } from "lucide-react";
import { useState } from "react";

/**
 * Offers the owner's words in the reader's language. The original is what shows first; a
 * translation always carries its label and a way back.
 */
export function useListingTranslation(listing: Listing) {
  const t = useT();
  const locale = useLocale();
  const [done, setDone] = useState<{ locale: string; text: TranslatedListing } | null>(null);
  const [showing, setShowing] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const written = listing.source_language ?? "en";
  const active = showing && done?.locale === locale ? done.text : null;

  async function translate() {
    if (done?.locale === locale) return setShowing(true);
    setState("busy");
    const text = await translateListingAction(listing.id, locale).catch(() => null);
    setState(text ? "idle" : "failed");
    if (text) {
      setDone({ locale, text });
      setShowing(true);
    }
  }

  const bar =
    written === locale ? null : (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-paper-2 px-3 py-1 text-sm text-ink-2">
        <Languages className="h-4 w-4 shrink-0" aria-hidden />
        {active ? <span>{t("translation.label", { language: localeName(written) })}</span> : null}
        <button
          type="button"
          disabled={state === "busy"}
          onClick={() => (active ? setShowing(false) : void translate())}
          className="min-h-11 cursor-pointer font-medium text-brand-600 hover:text-brand-700 disabled:opacity-60"
        >
          {state === "busy" ? t("translation.working") : t(active ? "translation.showOriginal" : "translation.translate", { language: localeName(locale) })}
        </button>
        {state === "failed" ? <span role="alert">{t("translation.failed")}</span> : null}
      </div>
    );
  /** The listing with the owner's words swapped for the translation, when that is what's showing. */
  const shown: Listing = active ? { ...listing, ...active, source_language: locale } : listing;
  return { bar, shown };
}
