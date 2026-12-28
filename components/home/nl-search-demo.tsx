"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { reasonText } from "@/lib/i18n/match-reason";
import { askSuziSearch } from "@/app/actions";
import { SuziPromptInput } from "@/components/home/suzi-prompt-input";
import { ThinkingDots } from "@/components/motion/thinking-dots";
import { buttonClasses } from "@/components/ui/button";
import { openSuziPanel } from "@/lib/suzi-events";
import type { SearchMatch } from "@/lib/types";
import { useClientSnapshot } from "@/lib/use-client-snapshot";
import { formatPrice } from "@/lib/utils";
import { ArrowRight, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

interface NlSearchDemoProps {
  /**
   * The query the server page ranked to produce `initialResults`. Also what
   * "All matches" carries while the field is still empty.
   */
  seedQuery: string;
  /** Ranked on the server, so this client bundle never imports the inventory. */
  initialResults: SearchMatch[];
}

/**
 * The homepage prompt: Zouza's own input (type or speak), four doors as
 * quick actions, and the ranked matches with the reasons behind each one.
 * Every real search goes through the server action, which uses the model
 * when one is configured and the deterministic ranker when not.
 */
export function NlSearchDemo({ seedQuery, initialResults }: NlSearchDemoProps) {
  const t = useT();
  const locale = useLocale();
  const micFirst = useClientSnapshot(isTouchDevice, false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchMatch[]>(initialResults);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  // Screen-reader announcement; a persistent live region so each change is spoken.
  const [announcement, setAnnouncement] = useState("");

  /** What was said so far, so "with a terrace" refines the search instead of replacing it. */
  const said = useRef<string[]>([]);
  function runSpoken(phrase: string) {
    said.current = [...said.current, phrase].slice(-5);
    const all = said.current.join(", ");
    setQuery(all);
    void runSearch(all);
  }

  async function runSearch(q: string) {
    const text = q.trim();
    if (!text || searching) return;
    setSearching(true);
    setFailed(false);
    setAnnouncement(t("home.reading"));
    const result = await askSuziSearch(text).catch(() => null);
    if (result) {
      setResults(result.matches);
      setAnnouncement(
        result.matches.length === 0
          ? t("home.noMatchesAnnounce")
          : t("home.shownAnnounce", { shown: Math.min(result.matches.length, 3), total: result.matches.length }),
      );
    } else {
      setFailed(true);
      setAnnouncement(t("home.searchFailedAnnounce"));
    }
    setSearching(false);
  }

  const shown = results.slice(0, 3);
  const allMatchesHref = `/ai-search?q=${encodeURIComponent(query.trim() || seedQuery)}`;

  return (
    <div>
      <SuziPromptInput
        value={query}
        onChange={(v) => {
          said.current = v.trim() ? [v] : [];
          setQuery(v);
        }}
        onSubmit={runSearch}
        onSpoken={runSpoken}
        disabled={searching}
        micFirst={micFirst}
        placeholder={t("home.placeholderExample")}
      />

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/ai-search" className={buttonClasses("outline", "md")}>
          {t("nav.findHome")}
        </Link>
        <Link href="/list-with-ai" className={buttonClasses("outline", "md")}>
          {t("home.listMine")}
        </Link>
        <Link href="/pro" className={buttonClasses("outline", "md")}>
          {t("home.agent")}
        </Link>
        <button type="button" onClick={openSuziPanel} className={buttonClasses("outline", "md")}>
          {t("nav.talk")}
        </button>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {searching ? (
        <p className="mt-8 flex items-center gap-2 text-sm text-muted">
          {t("home.reading")} <ThinkingDots />
        </p>
      ) : (
        <div className="mt-8 space-y-3">
          {failed ? (
            <p className="text-sm text-muted">{t("home.searchFailed")}</p>
          ) : null}

          {shown.length === 0 ? (
            <p className="text-sm text-muted">{t("home.noMatches")}</p>
          ) : (
            shown.map((r) => {
              const price = r.listing.mode === "rent" ? r.listing.price_monthly : r.listing.price_sale;
              return (
                <div
                  key={r.listing.id}
                  className="rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink rtl:text-right" dir="auto">{r.listing.title}</p>
                      <p className="mt-1 text-xs text-muted">
                        {r.listing.city} · {formatPrice(price ?? 0, locale)}
                        {r.listing.mode === "rent" ? t("home.perMonth") : ""}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                      {t("home.matchPercent", { n: r.match_percent })}
                    </span>
                  </div>

                  {r.reasons.length > 0 ? (
                    <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                      {r.reasons.map((reason) => (
                        <li key={reason.label} className="text-xs text-muted">
                          <span className="font-medium text-ink">{t(reason.label)}:</span> {reasonText(reason, t, locale)}
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <Link
                    href={`/property/${r.listing.id}#ai`}
                    className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-brand-600 hover:text-brand-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                    {t("home.ask")}
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
                  </Link>
                </div>
              );
            })
          )}

          {shown.length > 0 ? (
            <Link
              href={allMatchesHref}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700"
            >
              {t("home.allMatches")} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
