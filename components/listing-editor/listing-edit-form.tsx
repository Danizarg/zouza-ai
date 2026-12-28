"use client";

import { ConfirmationsPanel, DetailsEditor } from "@/components/listing-editor/details-editor";
import { FloorPlanField, type FloorPlanValue } from "@/components/floor-plan/field";
import { normalizePlan } from "@/lib/floor-plan";
import { saveFloorPlan } from "@/lib/save-floor-plan";
import { PhotoManager, type ManagedPhoto } from "@/components/listing-editor/photo-manager";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Confirmation } from "@/lib/listing-details";
import {
  detailsColumns,
  detailsFromRow,
  evaluate,
  isMissingColumnError,
  patchFromAnswer,
  withoutDetailsColumns,
  type DetailsValue,
  type GapContext,
} from "@/lib/listing-draft";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { describeWriteError } from "@/lib/supabase/errors";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export interface EditableRow {
  id: string;
  status: string;
  mode: string;
  title: string;
  price_monthly: number | null;
  bedrooms: number;
  bathrooms: number;
  size_m2: number;
  furnished: boolean;
  pets_allowed: boolean;
  owner_rules: string | null;
  description: string;
  plan_photos: number;
  plan_can_stage: boolean;
  [column: string]: unknown;
}

/**
 * The owner's edit screen for one listing: details, Zouza's questions, photos. "Save" keeps the
 * current status; "Publish" asks the database, which refuses while a confirmation is missing.
 */
export function ListingEditForm({ row, photos: initialPhotos }: { row: EditableRow; photos: ManagedPhoto[] }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [details, setDetails] = useState<DetailsValue>(() => detailsFromRow(row));
  const [fields, setFields] = useState({
    price_monthly: row.price_monthly,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    size_m2: row.size_m2,
    furnished: row.furnished,
    pets_allowed: row.pets_allowed,
  });
  const [photos, setPhotos] = useState<ManagedPhoto[]>(initialPhotos);
  const [floorPlan, setFloorPlan] = useState<FloorPlanValue>(() => {
    const model = normalizePlan(row.floor_plan_model);
    return {
      url: typeof row.floor_plan_url === "string" ? row.floor_plan_url : null,
      file: null,
      model,
      status: model && row.floor_plan_model_status === "approved" ? "approved" : model ? "draft" : "none",
    };
  });
  const [busy, setBusy] = useState<"save" | "publish" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const ctx: GapContext = {
    mode: row.mode,
    price_monthly: fields.price_monthly,
    bedrooms: fields.bedrooms,
    bathrooms: fields.bathrooms,
    size_m2: fields.size_m2,
    furnished: fields.furnished,
    pets_allowed: fields.pets_allowed,
    free_text: [row.owner_rules, row.description].filter(Boolean).join("\n"),
    // Questions an earlier AI check asked that are still open stay until answered.
    extra: ((row.confirmations as Confirmation[] | undefined) ?? []).filter((c) => c.key.startsWith("ai:") && c.status === "open"),
  };
  const { amenities, confirmations, blockers } = evaluate(details, ctx);

  function respond(c: Confirmation) {
    if (c.status === "confirmed" && c.answer) {
      const patch = patchFromAnswer(c.key, c.answer);
      if (patch) setFields((f) => ({ ...f, ...patch }));
    }
    setDetails((d) => ({ ...d, responses: [...d.responses.filter((r) => r.key !== c.key), c] }));
  }

  async function save(publish: boolean) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(publish ? "publish" : "save");
    setMessage(null);
    const columns = {
      ...detailsColumns({ ...details, responses: confirmations }, ctx, row.source_language ? String(row.source_language) : locale),
      ...fields,
      ...(publish ? { status: "published" } : {}),
    };
    const planProblem = await saveFloorPlan(supabase, row.id, floorPlan);
    if (planProblem) {
      setBusy(null);
      setMessage({ ok: false, text: t("plan.saveFailed") });
      return;
    }
    if (floorPlan.file) setFloorPlan((f) => ({ ...f, file: null }));
    let { error } = await supabase.from("listings").update(columns).eq("id", row.id);
    if (error && isMissingColumnError(error)) {
      ({ error } = await supabase.from("listings").update(withoutDetailsColumns(columns)).eq("id", row.id));
    }
    if (!error && photos.length > 0) {
      const arranged = await supabase.rpc("arrange_listing_images", {
        target: row.id,
        ordered: photos.map((p) => p.id),
        cover: photos.find((p) => p.cover)?.id ?? null,
        labels: photos.map((p) => p.category ?? null),
      });
      // The function comes with migration 0015; the details still save without it.
      if (arranged.error && arranged.error.code !== "PGRST202") error = arranged.error;
    }
    setBusy(null);
    if (error) {
      setMessage({ ok: false, text: describeWriteError(error, locale) });
      return;
    }
    setMessage({ ok: true, text: t(publish ? "wizard.published" : "wizard.saved") });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink sm:text-3xl">{t("listing.edit")}</h1>
          <p className="mt-1 text-sm text-muted rtl:text-right" dir="auto">
            {row.title}
            {row.status !== "published" ? ` · ${t("draft.badge")}` : ""}
          </p>
        </div>
        <Link href={`/dashboard/listings/${row.id}/verification`} className="ms-auto text-sm font-medium text-brand-600 hover:text-brand-700">
          {t("verify.title")}
        </Link>
        <Link href={`/property/${row.id}`} className="text-sm font-medium text-brand-600 hover:text-brand-700">
          {t("listing.view")}
        </Link>
      </div>

      <ConfirmationsPanel confirmations={confirmations} onRespond={respond} />

      <PhotoManager photos={photos} onChange={setPhotos} listingId={row.id} maxPhotos={row.plan_photos} canStage={row.plan_can_stage} />

      <FloorPlanField value={floorPlan} onChange={setFloorPlan} sizeM2={fields.size_m2} />

      <DetailsEditor
        value={details}
        onChange={setDetails}
        mode={row.mode}
        amenities={amenities}
        rent={fields.price_monthly}
        onRentChange={(n) => setFields((f) => ({ ...f, price_monthly: n }))}
      />

      {blockers.length > 0 && row.status !== "published" ? (
        <div role="status" className="rounded-xl border border-danger/30 bg-danger/5 p-5">
          <p className="flex items-center gap-2 font-medium text-ink">
            <AlertTriangle className="h-4 w-4 text-danger" aria-hidden />
            {t("publish.blocked.title")}
          </p>
          <ul className="mt-2 list-disc space-y-1 ps-6 text-sm text-ink-2">
            {blockers.map((b) => (
              <li key={b}>{t(`publish.blocked.${b}`)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {message ? (
        <p role="status" className={`flex items-center gap-2 text-sm ${message.ok ? "text-success" : "text-danger"}`}>
          {message.ok ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <AlertTriangle className="h-4 w-4" aria-hidden />}
          {message.text}
        </p>
      ) : null}

      <div className="sticky bottom-0 -mx-4 flex flex-wrap justify-end gap-2 border-t border-border bg-paper/95 px-4 py-3 backdrop-blur">
        <Button variant="outline" onClick={() => save(false)} disabled={busy !== null}>
          {busy === "save" ? "…" : row.status === "published" ? t("common.save") : t("draft.save")}
        </Button>
        {row.status !== "published" ? (
          <Button onClick={() => save(true)} disabled={busy !== null || blockers.length > 0}>
            {busy === "publish" ? "…" : t("listing.publish")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
