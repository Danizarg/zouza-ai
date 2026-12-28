"use client";

import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Star, X } from "lucide-react";
import Image from "next/image";
import { useState, type ReactNode } from "react";

export interface GridPhoto {
  url: string;
  category?: string | null;
  cover?: boolean;
  kind?: string;
}

/**
 * The owner's photo grid: drag to reorder (mouse), move earlier/later buttons (keyboard, touch,
 * screen readers), pick the cover. Room labels are shown small and only to organise.
 */
export function PhotoGrid<T extends GridPhoto>({
  photos,
  onChange,
  onRemove,
  extraAction,
}: {
  photos: T[];
  onChange: (next: T[]) => void;
  onRemove?: (index: number) => void;
  /** e.g. the AI staging button for one photo. */
  extraAction?: (photo: T, index: number) => ReactNode;
}) {
  const t = useT();
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  function move(from: number, to: number) {
    if (to < 0 || to >= photos.length || from === to) return;
    const next = [...photos];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  }
  const makeCover = (i: number) => onChange(photos.map((p, j) => ({ ...p, cover: j === i })));

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {photos.map((p, i) => (
        <li
          key={`${p.url}-${i}`}
          draggable
          onDragStart={(e) => {
            setDragFrom(i);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(i);
          }}
          onDragLeave={() => setOver((o) => (o === i ? null : o))}
          onDrop={(e) => {
            e.preventDefault();
            if (dragFrom !== null) move(dragFrom, i);
            setDragFrom(null);
            setOver(null);
          }}
          onDragEnd={() => {
            setDragFrom(null);
            setOver(null);
          }}
          className={cn(
            "group relative overflow-hidden rounded-lg border bg-paper-2",
            p.cover ? "border-brand-500 ring-2 ring-brand-500" : "border-border",
            over === i && dragFrom !== i && "ring-2 ring-brand-300",
            dragFrom === i && "opacity-50",
          )}
        >
          <div className="relative aspect-[4/3] cursor-grab active:cursor-grabbing">
            <Image src={p.url} alt="" fill className="object-cover" unoptimized sizes="(max-width: 640px) 50vw, 25vw" />
          </div>
          {p.cover ? (
            <span className="absolute start-2 top-2 rounded-md bg-brand-600 px-2 py-0.5 text-xs font-medium text-paper">{t("photos.cover")}</span>
          ) : null}
          {p.kind && p.kind !== "photo" ? (
            <span className="absolute end-2 top-2 rounded-md bg-ink/80 px-2 py-0.5 text-[11px] font-medium text-paper">
              {t(p.kind === "virtually_staged" ? "gallery.virtuallyStaged" : "gallery.aiRedesigned")}
            </span>
          ) : null}
          <div className="flex items-center justify-between gap-1 px-2 py-1.5">
            <span className="truncate text-[11px] text-muted">{p.category ? t(`photoCategory.${p.category}`) : `#${i + 1}`}</span>
            <span className="flex shrink-0 items-center">
              <button type="button" className="cursor-pointer rounded p-1 text-muted hover:text-ink disabled:opacity-30" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`${t("photos.moveEarlier")} (#${i + 1})`}>
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </button>
              <button type="button" className="cursor-pointer rounded p-1 text-muted hover:text-ink disabled:opacity-30" onClick={() => move(i, i + 1)} disabled={i === photos.length - 1} aria-label={`${t("photos.moveLater")} (#${i + 1})`}>
                <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </button>
              <button
                type="button"
                className={cn("cursor-pointer rounded p-1 hover:text-brand-600", p.cover ? "text-brand-600" : "text-muted")}
                onClick={() => makeCover(i)}
                aria-pressed={p.cover === true}
                aria-label={`${t("photos.makeCover")} (#${i + 1})`}
              >
                <Star className="h-4 w-4" aria-hidden fill={p.cover ? "currentColor" : "none"} />
              </button>
              {onRemove ? (
                <button type="button" className="cursor-pointer rounded p-1 text-muted hover:text-danger" onClick={() => onRemove(i)} aria-label={`${t("common.remove")} (#${i + 1})`}>
                  <X className="h-4 w-4" aria-hidden />
                </button>
              ) : null}
            </span>
          </div>
          {extraAction ? <div className="px-2 pb-2">{extraAction(p, i)}</div> : null}
        </li>
      ))}
    </ul>
  );
}
