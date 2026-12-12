"use client";

import { BlockButton } from "@/components/safety/block-button";
import { ReportButton } from "@/components/safety/report-button";
import { Button, buttonClasses } from "@/components/ui/button";
import { Label, Textarea, Input } from "@/components/ui/field";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { describeWriteError } from "@/lib/supabase/errors";
import type { Listing } from "@/lib/types";
import { CheckCircle2, Mail, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

type Panel = "none" | "message" | "viewing";

/** Messaging the owner and asking for a viewing. Nothing is reported as sent unless it was saved. */
export function ContactActions({ listing, viewerId }: { listing: Listing; viewerId: string | null }) {
  const [panel, setPanel] = useState<Panel>("none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [sent, setSent] = useState<{ message?: boolean; viewing?: boolean }>({});
  const owner = listing.owner_name || "the owner";

  if (!isSupabaseConfigured()) {
    return <p className="text-sm text-muted">Demo mode: messages and viewing requests are not sent.</p>;
  }

  if (!viewerId) {
    const next = encodeURIComponent(`/property/${listing.id}`);
    return (
      <div className="space-y-2">
        <Link href={`/auth/sign-in?next=${next}`} className={buttonClasses("primary", "md", "w-full")}>
          Sign in to contact {owner}
        </Link>
        <p className="text-center text-xs text-muted">
          New here?{" "}
          <Link href={`/auth/sign-up?next=${next}`} className="underline hover:text-ink">
            Create a free account
          </Link>
        </p>
      </div>
    );
  }

  if (viewerId === listing.owner_id) {
    return (
      <Link href="/dashboard/listings" className={buttonClasses("outline", "md", "w-full")}>
        This is your listing — manage it
      </Link>
    );
  }

  async function sendMessage(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !viewerId) return;
    const body = String(new FormData(e.currentTarget).get("body") ?? "").trim();
    if (!body) return;
    setBusy(true);
    setError("");

    // One thread per person per listing.
    let { data: conversation } = await supabase
      .from("conversations")
      .select("id")
      .eq("listing_id", listing.id)
      .eq("seeker_id", viewerId)
      .maybeSingle();
    if (!conversation) {
      const created = await supabase
        .from("conversations")
        .insert({ listing_id: listing.id, seeker_id: viewerId, owner_id: listing.owner_id })
        .select("id")
        .single();
      if (created.error) {
        setError(describeWriteError(created.error));
        setBusy(false);
        return;
      }
      conversation = created.data;
    }

    const { error: sendError } = await supabase
      .from("messages")
      .insert({ conversation_id: conversation.id, sender_id: viewerId, sender_kind: "user", body });
    setBusy(false);
    if (sendError) {
      setError(describeWriteError(sendError));
      return;
    }
    setConversationId(conversation.id);
    setSent((s) => ({ ...s, message: true }));
  }

  async function requestViewing(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !viewerId) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    const { error: insertError } = await supabase.from("viewing_requests").insert({
      listing_id: listing.id,
      requester_id: viewerId,
      kind: "viewing",
      preferred_date: String(data.get("date")),
      note: String(data.get("note") ?? "").trim() || null,
    });
    setBusy(false);
    if (insertError) {
      setError(describeWriteError(insertError));
      return;
    }
    setSent((s) => ({ ...s, viewing: true }));
  }

  function open(next: Panel) {
    setError("");
    setPanel(panel === next ? "none" : next);
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ink" onClick={() => open("message")}>
          <Mail className="h-4 w-4" aria-hidden />
          Contact owner
        </Button>
        <Button variant="outline" onClick={() => open("viewing")}>
          <MessageSquare className="h-4 w-4" aria-hidden />
          Request viewing
        </Button>
      </div>

      {panel === "message" ? (
        sent.message ? (
          <SuccessNote>
            Sent to {owner}.{" "}
            <Link href={`/dashboard/messages/${conversationId}`} className="underline">
              Open the conversation
            </Link>{" "}
            to see the reply.
          </SuccessNote>
        ) : (
          <form onSubmit={sendMessage} className="space-y-3 rounded-xl border border-border bg-paper-2 p-4">
            <div>
              <Label htmlFor="msg-body">Message</Label>
              <Textarea
                id="msg-body"
                name="body"
                required
                maxLength={4000}
                defaultValue={`Hi ${owner}, I'm interested in "${listing.title}". Is it still available?`}
              />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Sending…" : "Send message"}
            </Button>
          </form>
        )
      ) : null}

      {panel === "viewing" ? (
        sent.viewing ? (
          <SuccessNote>
            Request saved.{" "}
            <Link href="/dashboard" className="underline">
              Your dashboard
            </Link>{" "}
            shows whether {owner} has confirmed it.
          </SuccessNote>
        ) : (
          <form onSubmit={requestViewing} className="space-y-3 rounded-xl border border-border bg-paper-2 p-4">
            <div>
              <Label htmlFor="view-date">Preferred date</Label>
              <Input id="view-date" name="date" type="date" required min={new Date().toISOString().slice(0, 10)} />
            </div>
            <div>
              <Label htmlFor="view-note" hint="optional">
                Note to owner
              </Label>
              <Textarea
                id="view-note"
                name="note"
                maxLength={1000}
                placeholder="Morning or afternoon, video call preference, etc."
              />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Sending…" : "Request viewing"}
            </Button>
          </form>
        )
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-start gap-x-5 border-t border-border pt-1">
        <ReportButton targetType="listing" targetId={listing.id} reporterId={viewerId} label="Report listing" />
        <BlockButton blockedId={listing.owner_id} viewerId={viewerId} name={owner} redirectTo="/explore" />
      </div>
    </div>
  );
}

function SuccessNote({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="flex items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm text-ink-2">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
      <p>{children}</p>
    </div>
  );
}
