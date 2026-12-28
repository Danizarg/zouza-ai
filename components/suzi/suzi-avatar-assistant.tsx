"use client";

import { useT } from "@/lib/i18n/client";
import { SuziPromptInput } from "@/components/home/suzi-prompt-input";
import { SuziAvatarButton } from "@/components/suzi/suzi-avatar-button";
import { SuziGreetingBubble } from "@/components/suzi/suzi-greeting-bubble";
import { SuziMessageList, type SuziMessage } from "@/components/suzi/suzi-message-list";
import { SuziPanel } from "@/components/suzi/suzi-panel";
import { SuziPropertyContextCard } from "@/components/suzi/suzi-property-context-card";
import { SuziQuickActions } from "@/components/suzi/suzi-quick-actions";
import { askSuzi } from "@/app/actions";
import {
  getGreetingForPage,
  getPageSuggestions,
  getQuickActions,
} from "@/lib/ai/suzi-assistant";
import { getMockListing } from "@/lib/mock-data";
import { SUZI_OPEN_EVENT } from "@/lib/suzi-events";
import { useClientSnapshot } from "@/lib/use-client-snapshot";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

const DISMISSED_KEY = "suzi_greeting_dismissed";
const OPENED_KEY = "suzi_opened_before";

function readFlag(key: string): () => boolean {
  return () => typeof window !== "undefined" && window.localStorage.getItem(key) === "1";
}

function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

/**
 * Global, page-aware Zouza guide — floating on every page, mounted lazily
 * by SuziWidget from app/layout.tsx. Distinct from the per-property
 * AgentChat panel embedded in the property page itself; this one follows
 * the visitor everywhere and knows which route (and, on a property page,
 * which listing) they're looking at.
 *
 * Owns the dialog's open state and therefore its focus choreography:
 * focus moves into the panel when it opens and goes back to whatever
 * opened it (the avatar, or the header's "Talk to Zouza") when it closes.
 */
export function SuziAvatarAssistant({ onReady }: { onReady?: () => void }) {
  const pathname = usePathname() ?? "/";
  const t = useT();
  const router = useRouter();
  const micFirst = useClientSnapshot(isTouchDevice, false);
  const greetingDismissedBefore = useClientSnapshot(readFlag(DISMISSED_KEY), false);
  const openedBefore = useClientSnapshot(readFlag(OPENED_KEY), false);

  const [open, setOpen] = useState(false);
  const [showGreeting, setShowGreeting] = useState(false);
  // The greeting is kept as a key so it follows the chosen language.
  const [stored, setMessages] = useState<(SuziMessage & { greeting?: ReturnType<typeof getGreetingForPage> })[]>([]);
  const messages = stored.map((m) => (m.greeting ? { ...m, text: t(m.greeting.key, m.greeting.params) } : m));
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [typingIndex, setTypingIndex] = useState<number | null>(null);
  const panelId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLButtonElement>(null);
  /** Whatever had focus when the panel opened, so closing can hand it back. */
  const openerRef = useRef<HTMLElement | null>(null);

  const listingMatch = pathname.match(/^\/property\/([^/]+)/);
  const listing = listingMatch ? (getMockListing(listingMatch[1]) ?? null) : null;

  useEffect(() => {
    if (openedBefore || greetingDismissedBefore) return;
    const id = window.setTimeout(() => setShowGreeting(true), 5000);
    return () => window.clearTimeout(id);
  }, [pathname, openedBefore, greetingDismissedBefore]);

  const openPanel = useCallback(() => {
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    setOpen(true);
    setShowGreeting(false);
    window.localStorage.setItem(OPENED_KEY, "1");
    if (messages.length === 0) {
      setMessages([{ role: "suzi", text: "", greeting: getGreetingForPage(pathname, listing) }]);
      setTypingIndex(0);
    }
  }, [pathname, listing, messages.length]);

  const closePanel = useCallback(() => {
    setOpen(false);
    // Return focus to the opener; fall back to the avatar when the opener
    // is gone (e.g. a header button inside a mobile menu that has closed).
    const opener = openerRef.current;
    openerRef.current = null;
    const target = opener && document.contains(opener) ? opener : avatarRef.current;
    target?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closePanel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, closePanel]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [stored, thinking]);

  function dismissGreeting() {
    setShowGreeting(false);
    window.localStorage.setItem(DISMISSED_KEY, "1");
  }

  useEffect(() => {
    window.addEventListener(SUZI_OPEN_EVENT, openPanel);
    return () => window.removeEventListener(SUZI_OPEN_EVENT, openPanel);
  }, [openPanel]);

  // Tells the lazy-load wrapper the listener above is attached, so an
  // "open Zouza" request fired before this chunk arrived can be replayed.
  useEffect(() => {
    onReady?.();
  }, [onReady]);

  async function send(message: string) {
    const text = message.trim();
    if (!text || thinking) return;

    const history = messages.map((m) => ({
      role: m.role === "user" ? ("user" as const) : ("assistant" as const),
      content: m.text,
    }));
    const replyIndex = messages.length + 1;

    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setThinking(true);

    const [reply] = await Promise.all([
      askSuzi({ message: text, route: pathname, listing, history }).catch(() => null),
      new Promise((resolve) => window.setTimeout(resolve, 450)),
    ]);

    setMessages((prev) => [
      ...prev,
      {
        role: "suzi" as const,
        text:
          reply?.text ?? t("chat.error"),
      },
    ]);
    setTypingIndex(replyIndex);
    setThinking(false);

    const nav = reply?.navigation;
    if (nav) {
      window.setTimeout(() => router.push(nav.href), 900);
    }
  }

  const suggestions = getPageSuggestions(pathname).map((key) => t(key));
  const quickActions = getQuickActions(pathname).map((a) => ({
    ...a,
    label: t(a.label),
    prompt: a.prompt ? t(a.prompt) : undefined,
  }));
  const greeting = getGreetingForPage(pathname, listing);
  const markState = thinking ? "thinking" : "ready";

  return (
    <div
      className="fixed end-4 bottom-24 z-50 flex flex-col items-end gap-3 sm:end-6 sm:bottom-6"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {open ? (
        <SuziPanel
          id={panelId}
          panelRef={panelRef}
          state={markState}
          subtitle={t(listing ? "chat.aboutHome" : "chat.partner")}
          onClose={closePanel}
        >
          {listing ? <SuziPropertyContextCard listing={listing} /> : null}
          <SuziMessageList
            messages={messages}
            thinking={thinking}
            typingIndex={typingIndex}
            onTypingDone={() => setTypingIndex(null)}
            scrollRef={scrollRef}
          />
          {messages.length <= 1 ? (
            <div className="flex flex-wrap gap-2 border-t border-border px-4 pt-3">
              {suggestions.slice(0, 4).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="inline-flex min-h-8 items-center rounded-full border border-border bg-paper-2 px-3 py-1 text-start text-xs font-medium text-ink-2 transition-colors hover:border-brand-500 pointer-coarse:min-h-11 cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          ) : null}
          <div className="border-t border-border px-3 py-2.5">
            <SuziQuickActions actions={quickActions} onPrompt={send} />
          </div>
          <div className="border-t border-border p-3">
            <SuziPromptInput
              value={input}
              onChange={setInput}
              onSubmit={send}
              disabled={thinking}
              micFirst={micFirst}
            />
          </div>
          <p className="border-t border-border px-4 py-2 text-center text-[0.7rem] leading-snug text-muted">
            {t("chat.disclaimer")}
          </p>
        </SuziPanel>
      ) : showGreeting ? (
        <SuziGreetingBubble
          text={t(greeting.key, greeting.params)}
          onOpen={openPanel}
          onDismiss={dismissGreeting}
        />
      ) : null}

      <SuziAvatarButton
        ref={avatarRef}
        open={open}
        controls={panelId}
        state={markState}
        onClick={open ? closePanel : openPanel}
      />
    </div>
  );
}
