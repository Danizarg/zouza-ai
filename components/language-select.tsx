"use client";

import { LOCALES } from "@/lib/i18n/core";
import { setLocale, useLocale, useT } from "@/lib/i18n/client";
import { Globe } from "lucide-react";

/** Interface language. Lists every supported language by its own name. */
export function LanguageSelect({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  return (
    <label className={`flex items-center gap-1.5 text-sm text-muted ${className ?? ""}`}>
      <Globe className="h-4 w-4" aria-hidden />
      <span className="sr-only">{t("common.language")}</span>
      <select
        value={locale}
        onChange={(e) => setLocale(e.target.value)}
        className="cursor-pointer rounded-md border border-transparent bg-transparent py-1 pe-1 text-sm text-ink-2 hover:border-border focus:border-brand-500"
      >
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}
