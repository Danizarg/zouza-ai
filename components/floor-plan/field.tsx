"use client";

import { FloorPlanEditor } from "@/components/floor-plan/editor";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { PLAN_WIDTH, type FloorPlanModel, type Point } from "@/lib/floor-plan";
import { AlertTriangle, CheckCircle2, FileImage, X } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const FloorPlanViewer = dynamic(() => import("@/components/floor-plan/viewer").then((m) => m.FloorPlanViewer), { ssr: false });

export interface FloorPlanValue {
  /** What to show: the stored address, or a local preview before the listing is saved. */
  url: string | null;
  /** A new file still to be uploaded. */
  file: File | null;
  model: FloorPlanModel | null;
  status: "none" | "draft" | "approved";
}
export const NO_PLAN: FloorPlanValue = { url: null, file: null, model: null, status: "none" };

/** The plan as a JPEG data: URL big enough to read small print, and its proportions. */
async function readable(url: string): Promise<{ image: string; aspect: number }> {
  const img = new window.Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return { image: c.toDataURL("image/jpeg", 0.85), aspect: c.height / c.width };
}

/** The floor plan input under the photos: upload, preview, create a 3D view, correct it, approve it. */
export function FloorPlanField({ value, onChange, sizeM2 }: { value: FloorPlanValue; onChange: (v: FloorPlanValue) => void; sizeM2?: number | null }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [suggestion, setSuggestion] = useState<{ metres: number; a: Point; b: Point } | null>(null);
  /** The value when a slow read comes back: a plan replaced meanwhile must win. */
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });

  function pick(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 15 * 1024 * 1024) {
      setNote(t("plan.badFile"));
      return;
    }
    setNote("");
    setSuggestion(null);
    onChange({ url: URL.createObjectURL(file), file, model: null, status: "none" });
  }

  async function create(byHand: boolean) {
    const url = value.url;
    if (!url) return;
    setBusy(true);
    setNote("");
    try {
      const { image, aspect } = await readable(url);
      let model: FloorPlanModel | null = null;
      if (!byHand) {
        const res = await fetch("/api/floor-plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image, aspect }) });
        const body = (await res.json().catch(() => ({}))) as { plan?: FloorPlanModel | null; reason?: string; suggestion?: typeof suggestion; unclear?: string | null };
        model = res.ok ? body.plan ?? null : null;
        setSuggestion(body.suggestion ?? null);
        setNote(model ? body.unclear ?? "" : t(body.reason === "not_a_plan" ? "plan.notAPlan" : "plan.readFailed"));
      } else {
        const h = PLAN_WIDTH * aspect;
        model = { version: 1, aspect, rooms: [{ id: "room-1", name: "", kind: "living", points: [[300, h * 0.3], [700, h * 0.3], [700, h * 0.7], [300, h * 0.7]] }], openings: [], metres_per_unit: null };
      }
      if (model && latest.current.url === url) onChange({ ...latest.current, model, status: "draft" });
    } catch {
      setNote(t("plan.readFailed"));
    }
    setBusy(false);
  }

  return (
    <section className="rounded-xl border border-border bg-white p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-ink">{t("plan.title")}</h2>
      <p className="mt-1 text-sm text-muted">{t("plan.hint")}</p>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label={t("plan.upload")} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      {!value.url ? (
        <Button type="button" variant="outline" className="mt-4" onClick={() => input.current?.click()}><FileImage className="h-4 w-4" aria-hidden />{t("plan.upload")}</Button>
      ) : (
        <div className="mt-4 space-y-4">
          {value.model ? (
            <>
              <FloorPlanEditor plan={value.model} imageUrl={value.url} suggestion={suggestion} onChange={(model) => onChange({ ...value, model, status: "draft" })} />
              <h3 className="font-medium text-ink">{t("plan3d.title")}</h3>
              <FloorPlanViewer plan={value.model} sizeM2={sizeM2} className="h-96" />
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm text-ink-2">
                <input type="checkbox" className="mt-0.5 accent-brand-500" checked={value.status === "approved"} onChange={(e) => onChange({ ...value, status: e.target.checked ? "approved" : "draft" })} />
                <span>{t("plan.approve")}</span>
              </label>
              <p className={`flex items-center gap-2 text-sm ${value.status === "approved" ? "text-success" : "text-muted"}`}>
                {value.status === "approved" ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <AlertTriangle className="h-4 w-4" aria-hidden />}
                {t(value.status === "approved" ? "plan.approved" : "plan.notApproved")}
              </p>
            </>
          ) : (
            <>
              <Image src={value.url} alt={t("plan.original")} width={800} height={600} unoptimized className="h-auto max-h-96 w-full rounded-lg border border-border object-contain" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => void create(false)} disabled={busy}>{busy ? t("plan.reading") : t("plan.create3d")}</Button>
                <Button type="button" variant="outline" onClick={() => void create(true)} disabled={busy}>{t("plan.byHand")}</Button>
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => input.current?.click()}>{t("plan.replace")}</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(NO_PLAN)}><X className="h-4 w-4" aria-hidden />{t("plan.remove")}</Button>
          </div>
        </div>
      )}
      {note ? <p role="status" className="mt-3 text-sm text-ink-2">{note}</p> : null}
    </section>
  );
}
