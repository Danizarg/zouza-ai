"use client";

import { useT } from "@/lib/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useClientSnapshot } from "@/lib/use-client-snapshot";
import { cn } from "@/lib/utils";
import { Heart } from "lucide-react";
import { useEffect, useState } from "react";

const STORAGE_KEY = "zouza_saved_listings";

export function getSavedIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/** Homes saved on the account, copied into this browser once per page load. */
let accountSync: Promise<void> | null = null;

function syncFromAccount(): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return Promise.resolve();
  accountSync ??= (async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return;
    const { data } = await supabase.from("saved_listings").select("listing_id");
    if (data) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data.map((r) => r.listing_id)));
    }
  })();
  return accountSync;
}

async function saveToAccount(listingId: string, saved: boolean): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;
  const row = { user_id: session.user.id, listing_id: listingId };
  const { error } = saved
    ? await supabase.from("saved_listings").upsert(row, { onConflict: "user_id,listing_id", ignoreDuplicates: true })
    : await supabase.from("saved_listings").delete().match(row);
  if (error) console.warn("[saved]", error.message);
}

/** Favourite toggle: kept in this browser, and on the account when signed in. */
export function SaveButton({
  listingId,
  className,
}: {
  listingId: string;
  className?: string;
}) {
  const [, setVersion] = useState(0);
  const t = useT();
  const saved = useClientSnapshot(() => getSavedIds().includes(listingId), false);

  useEffect(() => {
    void syncFromAccount().then(() => setVersion((v) => v + 1));
  }, []);

  function toggle() {
    const ids = getSavedIds();
    const next = ids.includes(listingId)
      ? ids.filter((id) => id !== listingId)
      : [...ids, listingId];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    void saveToAccount(listingId, next.includes(listingId));
    setVersion((v) => v + 1);
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }}
      aria-pressed={saved}
      aria-label={t(saved ? "listing.saveRemove" : "listing.save")}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow-card backdrop-blur transition-transform hover:scale-105 cursor-pointer",
        className,
      )}
    >
      <Heart
        className={cn(
          "h-4.5 w-4.5 transition-colors",
          saved ? "fill-brand-600 text-brand-600" : "text-ink-2",
        )}
        aria-hidden
      />
    </button>
  );
}
