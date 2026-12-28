"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { describeWriteError } from "@/lib/supabase/errors";
import type { ListingStatus } from "@/lib/types";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Unpublish, publish again or delete one of your own listings. */
export function ListingActions({ id, ownerId, status }: { id: string; ownerId: string; status: ListingStatus }) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function setStatus(next: "published" | "archived") {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.from("listings").update({ status: next }).eq("id", id);
    setBusy(false);
    if (updateError) setError(describeWriteError(updateError, locale));
    else router.refresh();
  }

  async function remove() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    setError("");
    // Photos first: once the row is gone nothing points at them.
    // Those in R2 (www.zouza.ai/photos/...) through our server, older ones in Supabase Storage.
    const { data: rows } = await supabase.from("listing_images").select("url").eq("listing_id", id);
    const r2Urls = (rows ?? []).map((r) => r.url as string).filter((u) => u.includes("/photos/"));
    if (r2Urls.length > 0) {
      const res = await fetch("/api/photos/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ urls: r2Urls }),
      }).catch(() => null);
      if (!res?.ok) {
        setError(t("dashboard.photoDeleteFailed"));
        setBusy(false);
        return;
      }
    }
    const folder = `${ownerId}/${id}`;
    const { data: files } = await supabase.storage.from("listing-images").list(folder, { limit: 100 });
    if (files?.length) {
      const { error: removeError } = await supabase.storage
        .from("listing-images")
        .remove(files.map((f) => `${folder}/${f.name}`));
      if (removeError) {
        setError(t("dashboard.photoDeleteFailed"));
        setBusy(false);
        return;
      }
    }
    const { error: deleteError } = await supabase.from("listings").delete().eq("id", id);
    setBusy(false);
    if (deleteError) setError(describeWriteError(deleteError, locale));
    else router.refresh();
  }

  // A removed listing is Zouza's decision: its owner can change nothing.
  if (status === "removed") return null;

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {status === "published" ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus("archived")}>
          {t("dashboard.unpublish")}
        </Button>
      ) : null}
      {status === "archived" || status === "draft" ? (
        <Button size="sm" disabled={busy} onClick={() => setStatus("published")}>
          {t("listing.publish")}
        </Button>
      ) : null}
      {confirming ? (
        <>
          <Button size="sm" variant="ink" disabled={busy} onClick={remove}>
            {t(busy ? "dashboard.deleting" : "dashboard.deleteForGood")}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>
            {t("dashboard.keep")}
          </Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>
          {t("dashboard.delete")}
        </Button>
      )}
      {error ? (
        <p role="alert" className="w-full text-end text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
