"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";

/** Alert emails on or off. Keeps the language of someone's emails in step with the one they chose. */
export function EmailPreferences({ userId, initial }: { userId: string; initial: { alerts: boolean; locale: string } | null }) {
  const t = useT();
  const locale = useLocale();
  const [alerts, setAlerts] = useState(initial?.alerts ?? true);
  const [failed, setFailed] = useState(false);
  const saved = initial?.locale;

  useEffect(() => {
    if (saved === locale) return;
    // Best effort: the emails stay in the old language if this doesn't arrive.
    void getSupabaseBrowserClient()?.from("email_preferences").upsert({ user_id: userId, locale }, { onConflict: "user_id" }).then();
  }, [locale, saved, userId]);

  async function change(next: boolean) {
    setAlerts(next);
    setFailed(false);
    const result = await getSupabaseBrowserClient()?.from("email_preferences").upsert({ user_id: userId, alerts: next, locale }, { onConflict: "user_id" });
    if (result?.error) {
      setAlerts(!next);
      setFailed(true);
    }
  }

  return (
    <section id="emails" className="mt-8 scroll-mt-24">
      <h2 className="font-display text-xl font-semibold text-ink">{t("emails.title")}</h2>
      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-white p-4 text-sm text-ink">
        <input type="checkbox" className="accent-brand-500" checked={alerts} onChange={(e) => void change(e.target.checked)} />
        {t("emails.alerts")}
      </label>
      <p className="mt-2 text-xs text-muted">{t("emails.language")}</p>
      {failed ? <p role="alert" className="mt-2 text-sm text-danger">{t("verify.error.generic")}</p> : null}
    </section>
  );
}
