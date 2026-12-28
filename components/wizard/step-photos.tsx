"use client";

import { getMyEntitlements } from "@/app/actions";
import { FloorPlanField, type FloorPlanValue } from "@/components/floor-plan/field";
import { PhotoGrid } from "@/components/listing-editor/photo-grid";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { sortPhotos } from "@/lib/photo-sort";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Camera, Upload } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

/** Free plan default until the signed-in plan is known (the database enforces the real limit). */
const DEFAULT_MAX = 20;

export interface WizardPhoto {
  file: File;
  previewUrl: string;
  /** Zouza's room label, for ordering the gallery only (never a property fact). */
  category?: string | null;
  /** The owner's (or Zouza's suggested) cover. */
  cover?: boolean;
}

export function StepPhotos({
  photos,
  onChange,
  floorPlan,
  onFloorPlan,
  onBack,
  onContinue,
}: {
  photos: WizardPhoto[];
  onChange: (photos: WizardPhoto[]) => void;
  floorPlan: FloorPlanValue;
  onFloorPlan: (v: FloorPlanValue) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const t = useT();
  const [dragging, setDragging] = useState(false);
  const [maxPhotos, setMaxPhotos] = useState(DEFAULT_MAX);
  const [sorting, setSorting] = useState(false);
  const [limitHit, setLimitHit] = useState(false);

  useEffect(() => {
    let live = true;
    getMyEntitlements()
      .then((e) => live && setMaxPhotos(e.photos))
      .catch(() => null);
    return () => {
      live = false;
    };
  }, []);
  const inputRef = useRef<HTMLInputElement>(null);
  /** The list the last sort started from: a sort that finishes late must not undo the owner's changes. */
  const sortBase = useRef<WizardPhoto[] | null>(null);
  const headingId = useId();
  const hintId = useId();

  function openPicker() {
    inputRef.current?.click();
  }

  function addFiles(fileList: FileList | null) {
    if (!fileList) return;
    const room = Math.max(0, maxPhotos - photos.length);
    const picked = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    setLimitHit(picked.length > room);
    const next: WizardPhoto[] = picked.slice(0, room).map((file) => ({ file, previewUrl: URL.createObjectURL(file) }));
    if (next.length === 0) return;
    const all: WizardPhoto[] = [...photos, ...next];
    onChange(all);
    // Zouza labels the new photos by room and puts the gallery in order; the owner can change it.
    setSorting(true);
    sortBase.current = all;
    sortPhotos<WizardPhoto>(all, (p) => p.file)
      .then((sorted) => {
        if (sortBase.current === all) onChange(sorted);
      })
      .finally(() => setSorting(false));
  }

  function removeAt(index: number) {
    const next = photos.filter((_, i) => i !== index);
    // Keep a cover: if the cover went, the first photo takes over.
    if (photos[index]?.cover && next.length > 0) next[0] = { ...next[0], cover: true };
    setLimitHit(false);
    sortBase.current = null;
    onChange(next);
  }

  /* A click on the zone's own surface opens the picker. The "Choose photos"
     button and the file input already do that themselves (and the input's
     programmatic click bubbles up here), so their clicks are left alone. */
  function handleZoneClick(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, input")) return;
    openPicker();
  }

  /* Enter / Space while the zone itself has focus. Keys pressed on the
     button inside are its own business. */
  function handleZoneKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPicker();
    }
  }

  return (
    <div>
      <h1 id={headingId} className="text-2xl font-semibold text-ink sm:text-3xl">
        {t("wizard.uploadTitle")}
      </h1>
      <p className="mt-2 text-muted">
        {t(isSupabaseConfigured() ? "wizard.uploadSaved" : "wizard.uploadDemo")}
      </p>

      <div
        role="group"
        aria-labelledby={headingId}
        aria-describedby={hintId}
        tabIndex={0}
        onClick={handleZoneClick}
        onKeyDown={handleZoneKeyDown}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        className={`relative mt-6 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
          dragging ? "border-brand-500 bg-brand-50" : "border-border bg-paper-2 hover:border-border-strong"
        }`}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-card">
          <Camera className="h-5 w-5 text-ink-2" aria-hidden />
        </span>
        <p className="font-medium text-ink">{t("wizard.dragHere")}</p>
        <Button variant="outline" onClick={openPicker} disabled={photos.length >= maxPhotos}>
          {t("wizard.choosePhotos")}
        </Button>
        <p id={hintId} className="text-xs text-muted">
          {t("wizard.fileTypes")}
        </p>
        {/* Visually hidden, not display:none: it stays in the accessibility
            tree and can take focus, while the button and the zone are the
            tab stops (tabIndex -1 avoids a third stop for the same action). */}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          tabIndex={-1}
          aria-labelledby={headingId}
          className="sr-only"
          onChange={(e) => {
            addFiles(e.target.files);
            // Reset so the same file can be re-added after being removed.
            e.target.value = "";
          }}
        />
      </div>

      <p className="mt-3 text-sm text-muted" aria-live="polite">
        {t("photos.limit", { count: photos.length, max: maxPhotos })}
        {limitHit ? ` · ${t("photos.limitReached", { max: maxPhotos })}` : ""}
      </p>

      {photos.length > 0 ? (
        <div className="mt-4" aria-label={t("wizard.addedPhotos")}>
          <p className="mb-3 text-xs text-muted" aria-live="polite">
            {sorting ? t("photos.sorting") : photos.some((p) => p.category) ? `${t("photos.sorted")} ${t("photos.categoryNote")}` : t("photos.dragHint")}
          </p>
          <PhotoGrid photos={photos.map((p) => ({ ...p, url: p.previewUrl }))} onChange={(next) => {
              sortBase.current = null;
              onChange(next);
            }} onRemove={removeAt} />
        </div>
      ) : null}

      <div className="mt-6">
        <FloorPlanField value={floorPlan} onChange={onFloorPlan} />
      </div>

      <div className="mt-8 flex items-center justify-between">
        <Button variant="ghost" onClick={onBack}>
          {t("common.back")}
        </Button>
        <Button disabled={photos.length === 0} onClick={onContinue}>
          <Upload className="h-4 w-4" aria-hidden />
          {t(photos.length === 1 ? "wizard.continueWith.one" : "wizard.continueWith.other", { n: photos.length })}
        </Button>
      </div>
    </div>
  );
}
