"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { useT } from "@/lib/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { describeWriteError } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";
import { Lock, Wand2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

interface StagedVariant {
  id: string;
  url: string;
  kind: string;
  source_image_id: string;
  category?: string | null;
  cover?: boolean;
}

/**
 * "Stage with AI" for one photo. The owner describes the room, sees the original next to the
 * result, and decides whether to publish it. Published versions are labelled for viewers; the
 * original stays in the gallery.
 */
export function StagingButton({
  listingId,
  photo,
  allowed,
  onPublished,
}: {
  listingId: string;
  photo: { id: string; url: string; category?: string | null };
  allowed: boolean;
  onPublished: (variant: StagedVariant) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!allowed) {
    return (
      <Link href="/dashboard/billing" className="flex items-center gap-1 text-[11px] text-muted hover:text-brand-600">
        <Lock className="h-3 w-3" aria-hidden />
        {t("staging.button")} · Pro
      </Link>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-brand-600 hover:text-brand-700">
        <Wand2 className="h-3 w-3" aria-hidden />
        {t("staging.button")}
      </button>
      {open ? (
        <StagingDialog
          listingId={listingId}
          photo={photo}
          onClose={() => setOpen(false)}
          onPublished={(v) => {
            onPublished(v);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function StagingDialog({
  listingId,
  photo,
  onClose,
  onPublished,
}: {
  listingId: string;
  photo: { id: string; url: string; category?: string | null };
  onClose: () => void;
  onPublished: (variant: StagedVariant) => void;
}) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"virtually_staged" | "ai_redesigned">("virtually_staged");
  const [prompt, setPrompt] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState<"generate" | "publish" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const d = dialogRef.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  async function discard(url: string | null) {
    if (!url) return;
    await fetch("/api/photos/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ urls: [url] }),
    }).catch(() => null);
  }

  async function generate() {
    setBusy("generate");
    setError("");
    const previous = result;
    const res = await fetch("/api/photos/stage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ listing_id: listingId, image_id: photo.id, prompt, mode }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      const code = res ? ((await res.json().catch(() => ({}))) as { error?: string }).error : "network";
      setError(code === "plan_required" ? t("staging.planRequired") : t("staging.failed"));
      return;
    }
    const { url } = (await res.json()) as { url: string };
    setResult(url);
    void discard(previous);
  }

  async function publish() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !result) return;
    setBusy("publish");
    setError("");
    const { data, error: insertError } = await supabase
      .from("listing_images")
      .insert({ listing_id: listingId, url: result, sort_order: 999, kind: mode, source_image_id: photo.id, edit_prompt: prompt, category: photo.category ?? null })
      .select("id, url, kind, source_image_id, category")
      .single();
    setBusy(null);
    if (insertError || !data) {
      setError(describeWriteError(insertError));
      return;
    }
    onPublished({ ...(data as StagedVariant), cover: false });
  }

  async function close() {
    await discard(result);
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        void close();
      }}
      className="m-auto w-[min(56rem,calc(100vw-2rem))] rounded-xl border border-border bg-paper p-0 text-ink backdrop:bg-ink/60"
      aria-labelledby="staging-title"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-3">
        <h2 id="staging-title" className="font-display text-lg font-semibold">{t("staging.title")}</h2>
        <button type="button" onClick={() => void close()} className="cursor-pointer rounded p-1 text-muted hover:text-ink" aria-label={t("common.close")}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("staging.title")}>
          {(["virtually_staged", "ai_redesigned"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cn("min-h-10 cursor-pointer rounded-lg border px-3 text-sm", mode === m ? "border-brand-500 bg-brand-50" : "border-border")}
            >
              {t(m === "virtually_staged" ? "staging.modeStage" : "staging.modeRedesign")}
            </button>
          ))}
        </div>
        <Textarea
          aria-label={t("staging.prompt")}
          placeholder={t("staging.promptPlaceholder")}
          value={prompt}
          maxLength={800}
          onChange={(e) => setPrompt(e.target.value)}
          className="min-h-20"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <figure>
            <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-paper-2">
              <Image src={photo.url} alt="" fill className="object-cover" unoptimized />
            </div>
            <figcaption className="mt-1 text-xs text-muted">{t("staging.original")}</figcaption>
          </figure>
          <figure>
            <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-paper-2">
              {result ? <Image src={result} alt="" fill className="object-cover" unoptimized /> : null}
              {busy === "generate" ? <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">{t("staging.working")}</p> : null}
              {result ? (
                <span className="absolute start-2 top-2 rounded-md bg-ink/80 px-2 py-0.5 text-xs font-medium text-paper">
                  {t(mode === "virtually_staged" ? "gallery.virtuallyStaged" : "gallery.aiRedesigned")}
                </span>
              ) : null}
            </div>
            <figcaption className="mt-1 text-xs text-muted">{t("staging.result")}</figcaption>
          </figure>
        </div>
        <p className="text-xs leading-relaxed text-muted">{t("staging.labelNote")}</p>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={generate} disabled={busy !== null || prompt.trim().length < 3}>
            <Wand2 className="h-4 w-4" aria-hidden />
            {result ? t("staging.again") : t("staging.generate")}
          </Button>
          <Button type="button" onClick={publish} disabled={busy !== null || !result}>
            {t("staging.publish")}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
