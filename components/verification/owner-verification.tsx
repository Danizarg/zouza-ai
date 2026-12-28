"use client";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import {
  CHECK_KINDS,
  DOCUMENT_BUCKET,
  DOCUMENT_FOR,
  EMPTY_AUTHORIZATION,
  FORM,
  LOCKED,
  type AuthorizationRow,
  type CheckKind,
  type CheckRow,
  type DocumentRow,
} from "@/components/verification/labels";
import { useT } from "@/lib/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { CheckCircle2, Clock, FileText, Lock, Trash2, Upload, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
const MAX = 10 * 1024 * 1024;

export function CheckStatusLine({ status }: { status: CheckRow["status"] }) {
  const t = useT();
  const Icon = status === "passed" ? CheckCircle2 : status === "failed" || status === "expired" ? XCircle : Clock;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", status === "passed" ? "text-success" : status === "failed" || status === "needs_info" || status === "expired" ? "text-danger" : "text-muted")}>
      <Icon className="h-4 w-4" aria-hidden />
      {t(`verify.status.${status}`)}
    </span>
  );
}

/** Opens a private document through an address that stops working after a minute. */
export async function openDocument(path: string): Promise<boolean> {
  const tab = window.open("", "_blank");
  const { data } = (await getSupabaseBrowserClient()?.storage.from(DOCUMENT_BUCKET).createSignedUrl(path, 60)) ?? { data: null };
  if (!data || !tab) {
    tab?.close();
    return false;
  }
  tab.opener = null;
  tab.location.href = data.signedUrl;
  return true;
}

/** The three checks of one listing: identity, ownership and, for agents, authorization. */
export function OwnerVerification({
  listingId,
  userId,
  listerType: initialType,
  checks,
  documents,
  authorization,
}: {
  listingId: string;
  userId: string;
  listerType: "owner" | "agent";
  checks: CheckRow[];
  documents: DocumentRow[];
  authorization: AuthorizationRow | null;
}) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const [listerType, setListerType] = useState(initialType);
  const [form, setForm] = useState<AuthorizationRow>(authorization ?? EMPTY_AUTHORIZATION);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ kind: string; text: string } | null>(null);

  const say = (kind: string, code: string | undefined) => {
    const known = ["document_missing", "form_incomplete", "already_submitted", "verification_locked"].find((k) => code?.includes(k));
    setError({ kind, text: t(known ? `verify.error.${known}` : "verify.error.generic") });
  };

  async function changeType(next: "owner" | "agent") {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || next === listerType) return;
    setListerType(next);
    const { error: failed } = await supabase.from("listings").update({ lister_type: next }).eq("id", listingId);
    if (failed) {
      setListerType(listerType);
      say("type", failed.message);
    } else router.refresh();
  }

  async function upload(kind: CheckKind, file: File | undefined) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !file) return;
    const ext = TYPES[file.type];
    if (!ext || file.size > MAX) {
      setError({ kind, text: t("verify.error.file") });
      return;
    }
    setBusy(kind);
    setError(null);
    const path = `${userId}/${listingId}/${crypto.randomUUID()}.${ext}`;
    const stored = await supabase.storage.from(DOCUMENT_BUCKET).upload(path, file, { contentType: file.type });
    if (stored.error) say(kind, stored.error.message);
    else {
      const { error: failed } = await supabase.from("verification_documents").insert({ listing_id: listingId, kind: DOCUMENT_FOR[kind], path, file_name: file.name.slice(0, 200) });
      if (failed) {
        await supabase.storage.from(DOCUMENT_BUCKET).remove([path]);
        say(kind, failed.message);
      } else router.refresh();
    }
    setBusy(null);
  }

  async function remove(kind: CheckKind, doc: DocumentRow) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(kind);
    const { error: failed } = await supabase.from("verification_documents").delete().eq("id", doc.id);
    if (failed) say(kind, failed.message);
    else {
      await supabase.storage.from(DOCUMENT_BUCKET).remove([doc.path]);
      router.refresh();
    }
    setBusy(null);
  }

  async function submit(kind: CheckKind) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(kind);
    setError(null);
    let failed: { message: string } | null = null;
    if (kind === "authorization") {
      ({ error: failed } = await supabase.from("listing_authorizations").upsert({ listing_id: listingId, ...form, updated_at: new Date().toISOString() }));
    }
    if (!failed) ({ error: failed } = await supabase.rpc("submit_verification", { target: listingId, check_kind: kind }));
    setBusy(null);
    if (failed) say(kind, failed.message);
    else router.refresh();
  }

  return (
    <div className="space-y-6">
      <fieldset className="rounded-xl border border-border bg-white p-5">
        <legend className="px-1 text-sm font-medium text-ink">{t("verify.who")}</legend>
        <div className="flex flex-wrap gap-2">
          {(["owner", "agent"] as const).map((v) => (
            <label key={v} className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm", listerType === v ? "border-brand-500 bg-brand-50 text-ink" : "border-border text-ink-2")}>
              <input type="radio" name={`${id}-who`} className="accent-brand-500" checked={listerType === v} onChange={() => void changeType(v)} />
              {t(`verify.who.${v}`)}
            </label>
          ))}
        </div>
        {error?.kind === "type" ? <p role="alert" className="mt-2 text-sm text-danger">{error.text}</p> : null}
      </fieldset>

      {CHECK_KINDS.filter((k) => k !== "authorization" || listerType === "agent").map((kind) => {
        const check = checks.find((c) => c.kind === kind);
        const status = check?.status ?? "draft";
        const locked = LOCKED.includes(status);
        const docs = documents.filter((d) => d.kind === DOCUMENT_FOR[kind]);
        return (
          <section key={kind} className="rounded-xl border border-border bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">{t(`verify.${kind}`)}</h2>
              <CheckStatusLine status={status} />
            </div>
            <p className="mt-1 text-sm text-muted">{t(`verify.${kind}.hint`)}</p>
            {check?.message ? <p className="mt-3 rounded-lg bg-paper-2 p-3 text-sm text-ink-2" dir="auto">{check.message}</p> : null}

            {kind === "authorization" ? (
              <div className="mt-4 space-y-5">
                {FORM.map(({ section, fields }) => (
                  <fieldset key={section} disabled={locked}>
                    <legend className="text-sm font-semibold text-ink">{t(`verify.form.${section}`)}</legend>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      {fields.map((f) => (
                        <div key={f.key} className={f.key === "scope" || f.key === "address" ? "sm:col-span-2" : ""}>
                          <Label htmlFor={`${id}-${section}-${f.key}`} hint={f.required ? undefined : t("common.optional")}>{t(`verify.field.${f.key}`)}</Label>
                          <Input
                            id={`${id}-${section}-${f.key}`}
                            type={f.type ?? "text"}
                            maxLength={400}
                            placeholder={f.key === "scope" ? t("verify.field.scope.example") : undefined}
                            value={form[section][f.key] ?? ""}
                            onChange={(e) => setForm((v) => ({ ...v, [section]: { ...v[section], [f.key]: e.target.value } }))}
                          />
                        </div>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            ) : null}

            <ul className="mt-4 space-y-2">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3">
                  <button type="button" onClick={() => void openDocument(d.path)} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-sm text-ink hover:text-brand-600">
                    <FileText className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="truncate" dir="auto">{d.file_name}</span>
                  </button>
                  {!locked ? (
                    <button type="button" onClick={() => void remove(kind, d)} disabled={busy !== null} aria-label={`${t("common.remove")}: ${d.file_name}`} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-danger">
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
            {!locked ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-white px-4 text-sm font-medium text-ink focus-within:ring-2 focus-within:ring-brand-500 hover:bg-paper-2">
                  <Upload className="h-4 w-4" aria-hidden />
                  {t(`verify.upload.${DOCUMENT_FOR[kind]}`)}
                  <input type="file" className="sr-only" accept={Object.keys(TYPES).join()} disabled={busy !== null} onChange={(e) => { void upload(kind, e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                <Button type="button" disabled={busy !== null || docs.length === 0} onClick={() => void submit(kind)}>
                  {busy === kind ? "…" : t("verify.submit")}
                </Button>
              </div>
            ) : null}
            {error?.kind === kind ? <p role="alert" className="mt-3 text-sm text-danger">{error.text}</p> : null}
          </section>
        );
      })}
      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          {t("verify.private")} {t("verify.kept")}{" "}
          <Link href="/legal/privacy#documents" className="underline hover:text-ink">{t("auth.privacy")}</Link>
        </span>
      </p>
    </div>
  );
}
