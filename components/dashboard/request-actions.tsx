"use client";

import { RequestStatusBadge } from "@/components/dashboard/listing-status";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { describeWriteError } from "@/lib/supabase/errors";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** The only status changes the database allows: the owner answers, the requester cancels. */
export function RequestActions({
  id,
  incoming,
  status,
}: {
  id: string;
  incoming: boolean;
  status: "pending" | "confirmed" | "declined" | "cancelled";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function setStatus(next: "confirmed" | "declined" | "cancelled") {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.from("viewing_requests").update({ status: next }).eq("id", id);
    setBusy(false);
    if (updateError) setError(describeWriteError(updateError));
    else router.refresh();
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
      <RequestStatusBadge status={status} />
      {incoming && status === "pending" ? (
        <>
          <Button size="sm" disabled={busy} onClick={() => setStatus("confirmed")}>
            Confirm
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus("declined")}>
            Decline
          </Button>
        </>
      ) : null}
      {!incoming && (status === "pending" || status === "confirmed") ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus("cancelled")}>
          Cancel
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="w-full text-right text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
