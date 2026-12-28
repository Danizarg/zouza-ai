"use client";

import { useLocale, useT } from "@/lib/i18n/client";

/** Says, in the reader's language, that the page below is in English only. */
export function EnglishOnly() {
  const locale = useLocale();
  const t = useT();
  if (locale === "en") return null;
  return <p className="mb-4 rounded-xl border border-border bg-paper-2 p-3 text-sm text-ink-2">{t("legal.englishOnly")}</p>;
}
