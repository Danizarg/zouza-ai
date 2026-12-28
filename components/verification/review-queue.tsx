"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { DOCUMENT_FOR, FORM, type AuthorizationRow, type CheckRow, type DocumentRow } from "@/components/verification/labels";
import { CheckStatusLine, openDocument } from "@/components/verification/owner-verification";
import { useLocale, useT } from "@/lib/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export interface ReviewItem extends CheckRow {
  listing: { id: string; title: string; address_area: string; city: string; country: string; owner_name: string; lister_type: string } | null;
  documents: DocumentRow[];
  authorization: AuthorizationRow | null;
  /** The listing's other checks, so names can be compared across them. */
  others: Pick<CheckRow, "kind" | "status">[];
}

/** Zouza staff: open the private documents, compare, and record a decision with a reason. */
export function ReviewQueue({ items }: { items: ReviewItem[] }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);

  async function decide(item: ReviewItem, status: "in_review" | "needs_info" | "passed" | "failed") {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(item.id);
    setError(null);
    const { error: failed } = await supabase.rpc("decide_verification", { target_check: item.id, new_status: status, note: notes[item.id]?.trim() || null });
    setBusy(null);
    if (failed) {
      const known = ["reason_required", "own_listing", "not_submitted"].find((k) => failed.message.includes(k));
      setError({ id: item.id, text: t(known ? `review.error.${known}` : "verify.error.generic") });
    } else router.refresh();
  }

  if (items.length === 0) return <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted">{t("review.empty")}</p>;
  return (
    <ul className="space-y-6">
      {items.map((item) => (
        <li key={item.id} className="rounded-xl border border-border bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">{t(`verify.${item.kind}`)}</h2>
              <p className="text-sm text-ink-2" dir="auto">
                {item.listing?.title} · {[item.listing?.address_area, item.listing?.city, item.listing?.country].filter(Boolean).join(", ")}
              </p>
              <p className="text-sm text-muted">
                {t("review.account", { name: item.listing?.owner_name ?? "" })} · {t(`verify.who.${item.listing?.lister_type === "agent" ? "agent" : "owner"}`)}
                {item.submitted_at ? ` · ${new Date(item.submitted_at).toLocaleDateString(locale)}` : ""}
              </p>
            </div>
            <CheckStatusLine status={item.status} />
          </div>
          <p className="mt-3 rounded-lg bg-paper-2 p-3 text-sm text-ink-2">{t(`review.${item.kind}.how`)}</p>
          <p className="mt-2 text-xs text-muted">{item.others.map((o) => `${t(`verify.${o.kind}`)}: ${t(`verify.status.${o.status}`)}`).join(" · ")}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {item.documents.map((d) => (
              <li key={d.id}>
                <Button type="button" variant="outline" size="sm" onClick={() => void openDocument(d.path)}>
                  <FileText className="h-4 w-4" aria-hidden />
                  {t(`verify.upload.${d.kind}`)}: <span dir="auto">{d.file_name}</span>
                  {d.kind !== DOCUMENT_FOR[item.kind] ? ` (${t("review.otherCheck")})` : ""}
                </Button>
              </li>
            ))}
          </ul>
          {item.authorization && item.kind !== "identity" ? (
            <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {FORM.flatMap(({ section, fields }) =>
                fields
                  .filter((f) => item.authorization?.[section]?.[f.key])
                  .map((f) => (
                    <div key={`${section}-${f.key}`} className="flex gap-2">
                      <dt className="text-muted">{t(`verify.form.${section}`)}, {t(`verify.field.${f.key}`)}:</dt>
                      <dd className="text-ink" dir="auto">{item.authorization?.[section][f.key]}</dd>
                    </div>
                  )),
              )}
            </dl>
          ) : null}
          <label className="mt-4 block text-sm font-medium text-ink-2">
            {t("review.note")}
            <Textarea className="mt-1.5 min-h-20" maxLength={1000} value={notes[item.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [item.id]: e.target.value }))} />
          </label>
          {error?.id === item.id ? <p role="alert" className="mt-2 text-sm text-danger">{error.text}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {item.status === "submitted" ? <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={() => void decide(item, "in_review")}>{t("review.start")}</Button> : null}
            <Button type="button" size="sm" disabled={busy !== null} onClick={() => void decide(item, "passed")}>{t("review.pass")}</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void decide(item, "needs_info")}>{t("review.ask")}</Button>
            <Button type="button" variant="outline" size="sm" className="text-danger" disabled={busy !== null} onClick={() => void decide(item, "failed")}>{t("review.fail")}</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
