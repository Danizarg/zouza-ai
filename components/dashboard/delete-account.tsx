"use client";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useState } from "react";

/** Deletes the account and everything in it, through the `delete-account` Edge Function. */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<"idle" | "deleting" | "failed">("idle");

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase || typed !== "DELETE") return;
    setState("deleting");
    // First, while the session can still prove who is asking: stop any paid plan and remove stored photos.
    const cleared = await fetch("/api/photos/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => null);
    if (!cleared?.ok) {
      setState("failed");
      return;
    }
    const { error } = await supabase.functions.invoke("delete-account", { method: "POST" });
    if (error) {
      setState("failed");
      return;
    }
    // The account no longer exists, so only this browser's session is left to clear.
    await supabase.auth.signOut({ scope: "local" });
    window.localStorage.removeItem("zouza_saved_listings");
    window.location.assign("/");
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 cursor-pointer text-sm font-medium text-danger underline"
      >
        Delete my account
      </button>
    );
  }

  return (
    <form onSubmit={remove} className="space-y-3 rounded-xl border border-danger/30 bg-danger/5 p-5">
      <p className="text-sm text-ink-2">
        This permanently deletes your profile, listings, photos, messages, saved homes, viewing
        requests and reviews. It cannot be undone.
      </p>
      <div>
        <Label htmlFor="confirm-delete">Type DELETE to confirm</Label>
        <Input id="confirm-delete" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </div>
      {state === "failed" ? (
        <p role="alert" className="text-sm text-danger">
          Your account could not be deleted. Try again, or write to info@zouza.ai and we will do it
          for you.
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" variant="ink" disabled={typed !== "DELETE" || state === "deleting"}>
          {state === "deleting" ? "Deleting…" : "Delete account"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Keep my account
        </Button>
      </div>
    </form>
  );
}
