"use client";

import { PhotoGrid } from "@/components/listing-editor/photo-grid";
import { StagingButton } from "@/components/listing-editor/staging-dialog";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { sortPhotos } from "@/lib/photo-sort";
import { Sparkles } from "lucide-react";
import { useState } from "react";

export interface ManagedPhoto {
  id: string;
  url: string;
  category?: string | null;
  cover?: boolean;
  kind?: string;
  source_image_id?: string | null;
}

/** Order, cover and AI staging for a saved listing's photos. Changes are written on Save. */
export function PhotoManager({
  photos,
  onChange,
  listingId,
  maxPhotos,
  canStage,
}: {
  photos: ManagedPhoto[];
  onChange: (next: ManagedPhoto[]) => void;
  listingId: string;
  maxPhotos: number;
  canStage: boolean;
}) {
  const t = useT();
  const [sorting, setSorting] = useState(false);
  const real = photos.filter((p) => (p.kind ?? "photo") === "photo").length;

  async function sortWithZouza() {
    setSorting(true);
    // Re-label everything the AI labelled before; keep what the owner set.
    const next = await sortPhotos(
      photos.map((p) => ({ ...p, category: p.category ?? undefined })),
      (p) => p.url,
    );
    onChange(next.map((p) => ({ ...p, category: p.category ?? null })));
    setSorting(false);
  }

  return (
    <section className="rounded-xl border border-border bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">{t("photos.title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("photos.limit", { count: real, max: maxPhotos })}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={sortWithZouza} disabled={sorting || photos.length < 2}>
          <Sparkles className="h-4 w-4" aria-hidden />
          {sorting ? t("photos.sorting") : t("photos.sortNow")}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">{photos.some((p) => p.category) ? `${t("photos.sorted")} ${t("photos.categoryNote")}` : t("photos.dragHint")}</p>
      <div className="mt-4">
        <PhotoGrid
          photos={photos}
          onChange={onChange}
          extraAction={(p) =>
            (p.kind ?? "photo") === "photo" ? (
              <StagingButton
                listingId={listingId}
                photo={p}
                allowed={canStage}
                onPublished={(variant: ManagedPhoto) => onChange([...photos, variant])}
              />
            ) : null
          }
        />
      </div>
    </section>
  );
}
