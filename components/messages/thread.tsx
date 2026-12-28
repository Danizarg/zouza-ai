"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { BlockButton } from "@/components/safety/block-button";
import { ReportButton } from "@/components/safety/report-button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { describeWriteError } from "@/lib/supabase/errors";
import { cn, formatDate } from "@/lib/utils";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export interface ThreadMessage {
  id: string;
  sender_id: string | null;
  body: string;
  created_at: string;
}

export function Thread({
  conversationId,
  viewerId,
  counterpart,
  messages,
}: {
  conversationId: string;
  viewerId: string;
  counterpart: { id: string; name: string };
  messages: ThreadMessage[];
}) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Mark as read on open and whenever something new arrives.
  useEffect(() => {
    getSupabaseBrowserClient()
      ?.rpc("mark_conversation_read", { conversation_id: conversationId })
      .then(() => {});
  }, [conversationId, messages.length]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const channel = supabase
      .channel(`conversation:${conversationId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        () => router.refresh(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, router]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    const body = draft.trim();
    if (!supabase || !body) return;
    setBusy(true);
    setError("");
    const { error: sendError } = await supabase
      .from("messages")
      .insert({ conversation_id: conversationId, sender_id: viewerId, sender_kind: "user", body });
    setBusy(false);
    if (sendError) {
      setError(describeWriteError(sendError, locale));
      return;
    }
    setDraft("");
    router.refresh();
  }

  return (
    <div className="mt-6">
      <ul className="space-y-3">
        {messages.map((m) => {
          const mine = m.sender_id === viewerId;
          return (
            <li key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
              <p
                className={cn(
                  "max-w-[75%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line",
                  mine ? "rounded-ee-md bg-brand-900 text-paper" : "rounded-es-md bg-paper-2 text-ink-2",
                )}
               dir="auto">
                {m.body}
              </p>
              <span className="mt-1 text-xs text-muted">{formatDate(m.created_at, locale)}</span>
              {mine ? null : <ReportButton targetType="message" targetId={m.id} reporterId={viewerId} />}
            </li>
          );
        })}
      </ul>

      <form onSubmit={send} className="mt-6 flex items-center gap-2 border-t border-border pt-4">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("messages.type")}
          aria-label={t("messages.message")}
          maxLength={4000}
          className="min-h-11 flex-1 rounded-lg border border-border bg-white px-4 py-2.5 text-sm focus:border-brand-500"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          aria-label={t("chat.send")}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-brand-900 text-paper disabled:opacity-40"
        >
          <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
        </button>
      </form>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-start gap-x-5">
        <ReportButton targetType="user" targetId={counterpart.id} reporterId={viewerId} label={t("safety.reportName", { name: counterpart.name })} />
        <BlockButton blockedId={counterpart.id} viewerId={viewerId} name={counterpart.name} redirectTo="/dashboard/messages" />
      </div>
    </div>
  );
}
