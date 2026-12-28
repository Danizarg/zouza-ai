"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { describeWriteError } from "@/lib/supabase/errors";
import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const LINK = "inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-xs font-medium";

/** Blocking hides each person's listings, messages and reviews from the other (migration 0007). */
export function BlockButton({
  blockedId,
  viewerId,
  name,
  redirectTo,
}: {
  blockedId: string;
  viewerId: string;
  name: string;
  redirectTo: string;
}) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function block() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { error: insertError } = await supabase
      .from("blocks")
      .insert({ blocker_id: viewerId, blocked_id: blockedId });
    // 23505: already blocked, which is what was asked for.
    if (insertError && insertError.code !== "23505") {
      setError(describeWriteError(insertError, locale));
      return;
    }
    router.push(redirectTo);
    router.refresh();
  }

  return (
    <div>
      {confirming ? (
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
          {t("safety.confirmBlock", { name })}
          <button type="button" onClick={block} className={`${LINK} text-danger`}>
            {t("safety.block")}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className={`${LINK} text-muted`}>
            {t("common.cancel")}
          </button>
        </p>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={`${LINK} text-muted hover:text-ink`}>
          <Ban className="h-3.5 w-3.5" aria-hidden />
          {t("safety.blockName", { name })}
        </button>
      )}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
