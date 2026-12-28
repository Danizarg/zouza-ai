"use client";

import { rich } from "@/components/t";
import { useLocale, useT } from "@/lib/i18n/client";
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
  const t = useT();
  const locale = useLocale();
  const owner = listing.owner_name || t("contact.theOwner");

  if (!isSupabaseConfigured()) {
    return <p className="text-sm text-muted">{t("contact.demo")}</p>;
  }

  if (!viewerId) {
    const next = encodeURIComponent(`/property/${listing.id}`);
    return (
      <div className="space-y-2">
        <Link href={`/auth/sign-in?next=${next}`} className={buttonClasses("primary", "md", "w-full")}>
          {t("contact.signIn", { owner })}
        </Link>
        <p className="text-center text-xs text-muted">
          {t("contact.newHere")}{" "}
          <Link href={`/auth/sign-up?next=${next}`} className="underline hover:text-ink">
            {t("contact.createFree")}
          </Link>
        </p>
      </div>
    );
  }

  if (viewerId === listing.owner_id) {
    return (
      <Link href="/dashboard/listings" className={buttonClasses("outline", "md", "w-full")}>
        {t("contact.yourListing")}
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
        setError(describeWriteError(created.error, locale));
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
      setError(describeWriteError(sendError, locale));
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
      setError(describeWriteError(insertError, locale));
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
          {t("contact.owner")}
        </Button>
        <Button variant="outline" onClick={() => open("viewing")}>
          <MessageSquare className="h-4 w-4" aria-hidden />
          {t("contact.viewing")}
        </Button>
      </div>

      {panel === "message" ? (
        sent.message ? (
          <SuccessNote>
            {rich(t("contact.sentTo", { owner }), {
              link: (
                <Link href={`/dashboard/messages/${conversationId}`} className="underline">
                  {t("contact.openConversation")}
                </Link>
              ),
            })}
          </SuccessNote>
        ) : (
          <form onSubmit={sendMessage} className="space-y-3 rounded-xl border border-border bg-paper-2 p-4">
            <div>
              <Label htmlFor="msg-body">{t("messages.message")}</Label>
              <Textarea
                id="msg-body"
                name="body"
                required
                maxLength={4000}
                defaultValue={t("contact.defaultMessage", { owner, title: listing.title })}
              />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {t(busy ? "contact.sending" : "contact.sendMessage")}
            </Button>
          </form>
        )
      ) : null}

      {panel === "viewing" ? (
        sent.viewing ? (
          <SuccessNote>
            {rich(t("contact.saved", { owner }), {
              link: (
                <Link href="/dashboard" className="underline">
                  {t("contact.yourDashboard")}
                </Link>
              ),
            })}
          </SuccessNote>
        ) : (
          <form onSubmit={requestViewing} className="space-y-3 rounded-xl border border-border bg-paper-2 p-4">
            <div>
              <Label htmlFor="view-date">{t("contact.preferredDate")}</Label>
              <Input id="view-date" name="date" type="date" required min={new Date().toISOString().slice(0, 10)} />
            </div>
            <div>
              <Label htmlFor="view-note" hint={t("contact.optional")}>
                {t("contact.note")}
              </Label>
              <Textarea
                id="view-note"
                name="note"
                maxLength={1000}
                placeholder={t("contact.notePlaceholder")}
              />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {t(busy ? "contact.sending" : "contact.viewing")}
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
        <ReportButton targetType="listing" targetId={listing.id} reporterId={viewerId} label={t("contact.reportListing")} />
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
