"use client";

import { useT } from "@/lib/i18n/client";
import type { ListingPhoto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Expand, X, ZoomIn, ZoomOut } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type WheelEvent } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getAttribute("aria-hidden") !== "true" && el.offsetParent !== null,
  );
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The label an AI-edited image always carries, wherever it is shown. */
function EditedLabel({ kind }: { kind?: string }) {
  const t = useT();
  if (!kind || kind === "photo") return null;
  return (
    <span className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-ink/80 px-2 py-0.5 text-xs font-medium text-paper">
      {t(kind === "virtually_staged" ? "gallery.virtuallyStaged" : "gallery.aiRedesigned")}
    </span>
  );
}

/** With fewer than five photos the small ones grow, so the grid has no hole. */
function tileShape(i: number, total: number): string {
  if (total === 2) return "aspect-square sm:col-span-2 sm:row-span-2";
  if (total === 3 || (total === 4 && i === 2)) return "aspect-[2/1] sm:col-span-2";
  return "aspect-square";
}

export function Gallery({ images, title, photos }: { images: string[]; title: string; photos?: ListingPhoto[] }) {
  const t = useT();
  const [lightbox, setLightbox] = useState<number | null>(null);
  /** The thumbnail that opened the viewer — focus goes back to it on close. */
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const kindOf = (i: number) => photos?.find((p) => p.url === images[i])?.kind;

  function open(index: number, event: MouseEvent<HTMLButtonElement>) {
    openerRef.current = event.currentTarget;
    setLightbox(index);
  }

  function close() {
    setLightbox(null);
    const opener = openerRef.current;
    openerRef.current = null;
    opener?.focus();
  }

  useEffect(() => {
    if (lightbox === null) return;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [lightbox]);

  const total = images.length;

  return (
    <>
      <div className="grid gap-1.5 overflow-hidden rounded-xl sm:grid-cols-4 sm:grid-rows-2">
        <button
          type="button"
          onClick={(e) => open(0, e)}
          aria-label={t("gallery.open", { n: 1, total })}
          className={cn("relative aspect-[4/3] cursor-zoom-in bg-paper-2 sm:row-span-2", total === 1 ? "sm:col-span-4 sm:aspect-[2/1]" : "sm:col-span-2 sm:aspect-auto")}
        >
          <Image src={images[0]} alt={title} fill priority sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" />
          <EditedLabel kind={kindOf(0)} />
          <span className="absolute end-2 bottom-2 rounded-md bg-ink/60 px-2 py-0.5 text-xs text-paper sm:hidden">
            {t("gallery.counter", { n: 1, total })}
          </span>
        </button>
        {images.slice(1, 5).map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={(e) => open(i + 1, e)}
            aria-label={t("gallery.open", { n: i + 2, total })}
            className={cn("relative hidden cursor-zoom-in bg-paper-2 sm:block", tileShape(i, total))}
          >
            <Image src={src} alt="" fill sizes="25vw" className="object-cover" />
            <EditedLabel kind={kindOf(i + 1)} />
            {i === 3 && total > 5 ? (
              <span className="absolute inset-0 flex items-center justify-center bg-brand-900/50 text-sm font-medium text-paper">
                <Expand className="me-1.5 h-4 w-4" aria-hidden />+{total - 5}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {lightbox !== null ? (
        <Lightbox
          key="lightbox"
          images={images}
          index={lightbox}
          onIndex={setLightbox}
          onClose={close}
          title={title}
          kindOf={kindOf}
          closeRef={closeRef}
        />
      ) : null}
    </>
  );
}

function Lightbox({
  images,
  index,
  onIndex,
  onClose,
  title,
  kindOf,
  closeRef,
}: {
  images: string[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  title: string;
  kindOf: (i: number) => string | undefined;
  closeRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const t = useT();
  const total = images.length;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startDist: number; startZoom: number; lastX: number; lastY: number; startX: number; moved: boolean } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  function go(delta: number) {
    if (total < 2) return;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    onIndex((index + delta + total) % total);
  }

  /** Keeps the zoomed image from being dragged off screen. */
  function clampPan(p: { x: number; y: number }, z: number) {
    const el = stageRef.current;
    if (!el || z <= 1) return { x: 0, y: 0 };
    const maxX = ((z - 1) * el.clientWidth) / 2;
    const maxY = ((z - 1) * el.clientHeight) / 2;
    return { x: clamp(p.x, -maxX, maxX), y: clamp(p.y, -maxY, maxY) };
  }

  function zoomTo(z: number) {
    const next = clamp(z, MIN_ZOOM, MAX_ZOOM);
    setZoom(next);
    setPan((p) => clampPan(p, next));
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      if (zoom > 1) zoomTo(1);
      else onClose();
      return;
    }
    const rtl = document.documentElement.dir === "rtl";
    if (e.key === "ArrowRight") {
      e.preventDefault();
      if (zoom > 1) setPan((p) => clampPan({ ...p, x: p.x - 60 }, zoom));
      else go(rtl ? -1 : 1);
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (zoom > 1) setPan((p) => clampPan({ ...p, x: p.x + 60 }, zoom));
      else go(rtl ? 1 : -1);
      return;
    }
    if (e.key === "ArrowUp" && zoom > 1) {
      e.preventDefault();
      setPan((p) => clampPan({ ...p, y: p.y + 60 }, zoom));
      return;
    }
    if (e.key === "ArrowDown" && zoom > 1) {
      e.preventDefault();
      setPan((p) => clampPan({ ...p, y: p.y - 60 }, zoom));
      return;
    }
    if (e.key === "+" || e.key === "=") return zoomTo(zoom + 0.5);
    if (e.key === "-" || e.key === "_") return zoomTo(zoom - 0.5);
    if (e.key === "0") return zoomTo(1);
    if (e.key !== "Tab") return;
    const root = e.currentTarget;
    const items = focusableWithin(root);
    if (items.length === 0) return e.preventDefault();
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const inside = active instanceof HTMLElement && active !== root && root.contains(active);
    if (e.shiftKey ? !inside || active === first : !inside || active === last) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }

  function onWheel(e: WheelEvent<HTMLDivElement>) {
    // Trackpad pinch arrives as ctrl+wheel; a plain wheel also zooms here since the page is locked.
    zoomTo(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const dist = pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gesture.current = { startDist: dist, startZoom: zoom, lastX: e.clientX, lastY: e.clientY, startX: e.clientX, moved: false };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const pts = [...pointers.current.values()];
    if (pts.length === 2 && g.startDist > 0) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      zoomTo(g.startZoom * (dist / g.startDist));
      g.moved = true;
      return;
    }
    const dx = e.clientX - g.lastX;
    const dy = e.clientY - g.lastY;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    if (Math.abs(e.clientX - g.startX) > 6) g.moved = true;
    if (zoom > 1) setPan((p) => clampPan({ x: p.x + dx, y: p.y + dy }, zoom));
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) return;
    gesture.current = null;
    // A horizontal swipe at normal size moves to the next or previous photo.
    if (g && zoom <= 1 && Math.abs(e.clientX - g.startX) > 50) {
      const rtl = document.documentElement.dir === "rtl";
      go((e.clientX < g.startX ? 1 : -1) * (rtl ? -1 : 1));
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("gallery.counter", { n: index + 1, total })}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-50 flex flex-col bg-ink/95 text-paper"
    >
      <div className="flex items-center justify-between gap-2 p-3">
        <span className="px-2 text-sm tabular-nums" aria-live="polite">
          {t("gallery.counter", { n: index + 1, total })}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => zoomTo(zoom - 0.5)} disabled={zoom <= MIN_ZOOM} aria-label={t("gallery.zoomOut")} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40">
            <ZoomOut className="h-5 w-5" aria-hidden />
          </button>
          <button type="button" onClick={() => zoomTo(zoom + 0.5)} disabled={zoom >= MAX_ZOOM} aria-label={t("gallery.zoomIn")} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40">
            <ZoomIn className="h-5 w-5" aria-hidden />
          </button>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t("common.close")} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-white/10">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={stageRef}
          className={cn("absolute inset-0 touch-none overflow-hidden select-none", zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in")}
          onWheel={onWheel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={() => zoomTo(zoom > 1 ? 1 : 2.5)}
        >
          <div
            className="absolute inset-4 transition-transform duration-75 ease-out"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          >
            <Image
              src={images[index]}
              alt={`${title} — ${t("gallery.counter", { n: index + 1, total })}`}
              fill
              sizes="100vw"
              className="object-contain"
              draggable={false}
            />
          </div>
          <EditedLabel kind={kindOf(index)} />
        </div>

        {total > 1 ? (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t("gallery.previous")} className="absolute start-2 top-1/2 flex h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/40 hover:bg-black/60">
              <ChevronLeft className="h-6 w-6 rtl:rotate-180" aria-hidden />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t("gallery.next")} className="absolute end-2 top-1/2 flex h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/40 hover:bg-black/60">
              <ChevronRight className="h-6 w-6 rtl:rotate-180" aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      {kindOf(index) && kindOf(index) !== "photo" ? (
        <p className="px-4 pt-2 text-center text-xs text-paper/80">{t("gallery.editedNote")}</p>
      ) : null}
      <div className="flex justify-center gap-1.5 overflow-x-auto p-3" aria-hidden>
        {images.map((src, i) => (
          <button
            key={`${src}-${i}`}
            type="button"
            tabIndex={-1}
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              onIndex(i);
            }}
            className={cn("relative h-12 w-16 shrink-0 cursor-pointer overflow-hidden rounded", i === index ? "ring-2 ring-paper" : "opacity-50 hover:opacity-80")}
          >
            <Image src={src} alt="" fill sizes="64px" className="object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}
