"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { homePin, placePin, PLACE_SYMBOL } from "@/components/map/pins";
import { useMap } from "@/components/map/use-map";
import { useLocale, useT } from "@/lib/i18n/client";
import { formatDistance, NEARBY_CATEGORIES, type NearbyCategory, type NearbyPlace, type PlacesByCategory } from "@/lib/geo/nearby";
import { cn } from "@/lib/utils";
import type { Marker } from "maplibre-gl";
import { Maximize2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

interface Props {
  lat: number;
  lng: number;
  /** The pin is the area, not the door: distances are then approximate too. */
  approximate: boolean;
  label: string;
}

/** The map below a listing: nearby places on it, and an enlarge button for a full-screen view. */
export function PropertyMap(props: Props) {
  const t = useT();
  const [places, setPlaces] = useState<PlacesByCategory | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [large, setLarge] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const { lat, lng } = props;

  useEffect(() => {
    let live = true;
    fetch("/api/nearby", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ points: [{ id: "home", lat, lng }], categories: NEARBY_CATEGORIES }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body: { places: Record<string, PlacesByCategory> }) => {
        if (!live) return;
        const found = body.places.home ?? {};
        setPlaces(found);
        setFailed(Object.values(found).every((v) => v === null));
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [lat, lng, attempt]);

  return (
    <div className="mt-4">
      <MapWithPanel
        {...props}
        places={places}
        className="h-80"
        action={
          <button
            ref={opener}
            type="button"
            onClick={() => setLarge(true)}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium text-ink shadow-card hover:bg-paper-2"
          >
            <Maximize2 className="h-4 w-4" aria-hidden />
            {t("map.enlarge")}
          </button>
        }
      />
      {failed ? (
        <p className="mt-2 text-sm text-muted">
          {t("nearby.failed")}{" "}
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setAttempt((a) => a + 1);
            }}
            className="cursor-pointer font-medium text-brand-600 hover:text-brand-700"
          >
            {t("common.retry")}
          </button>
        </p>
      ) : null}
      <p className="mt-2 text-xs text-muted">{props.approximate ? `${t("map.approximateHome")} ` : ""}{t("nearby.source")}</p>
      {large ? (
        <LargeMap
          onClose={() => {
            setLarge(false);
            opener.current?.focus();
          }}
        >
          <MapWithPanel {...props} places={places} className="h-full" large />
        </LargeMap>
      ) : null}
    </div>
  );
}

function LargeMap({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={t("map.large")}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-0 h-dvh max-h-none w-dvw max-w-none bg-paper p-0"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute end-3 top-3 z-20 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium text-ink shadow-lift hover:bg-paper-2"
      >
        <X className="h-4 w-4" aria-hidden />
        {t("common.close")}
      </button>
      {children}
    </dialog>
  );
}

function MapWithPanel({
  lat,
  lng,
  approximate,
  label,
  places,
  className,
  action,
  large = false,
}: Props & { places: PlacesByCategory | null; className: string; action?: React.ReactNode; large?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const container = useRef<HTMLDivElement>(null);
  const { ready, failed } = useMap(container, [lng, lat], large ? 14.5 : 13.5);
  const [category, setCategory] = useState<NearbyCategory | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const shown = useMemo(
    () => NEARBY_CATEGORIES.filter((c) => category === "all" || c === category).flatMap((c) => (places?.[c] ?? []).slice(0, category === "all" ? 3 : 6)),
    [places, category],
  );
  const selected = shown.find((p) => p.id === selectedId) ?? null;
  const nameOf = (p: NearbyPlace) => p.name || t(`nearby.${p.category}`);

  useEffect(() => {
    if (!ready) return;
    const { map, lib } = ready;
    const home = new lib.Marker({ element: homePin(label), anchor: "bottom" }).setLngLat([lng, lat]).addTo(map);
    home.getElement().style.zIndex = "2";
    return () => void home.remove();
  }, [ready, lat, lng, label]);

  useEffect(() => {
    if (!ready) return;
    const { map, lib } = ready;
    const markers: Marker[] = shown.map((p) => {
      const el = placePin(PLACE_SYMBOL[p.category], p.name || t(`nearby.${p.category}`), p.id === selectedId);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        setSelectedId(p.id);
      });
      const m = new lib.Marker({ element: el, anchor: "bottom" }).setLngLat([p.point.lng, p.point.lat]).addTo(map);
      el.style.zIndex = p.id === selectedId ? "4" : "1";
      return m;
    });
    const clear = () => setSelectedId(null);
    map.on("click", clear);
    return () => {
      map.off("click", clear);
      markers.forEach((m) => m.remove());
    };
  }, [ready, shown, selectedId, t]);

  return (
    <div className={cn("relative flex flex-col overflow-hidden border-border bg-paper-2 sm:flex-row", large ? "" : "rounded-xl border", className)}>
      <div className="relative min-h-0 flex-1">
        <div ref={container} className="h-full w-full" dir="ltr" role="application" aria-label={t("map.home")} />
        {failed ? <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">{t("map.failed")}</p> : null}
        <div className={cn("absolute start-3 top-3 z-10 flex flex-wrap gap-2", large ? "end-32" : "end-3")}>
          {action}
          {large ? (
            <label>
              <span className="sr-only">{t("nearby.filter")}</span>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as NearbyCategory | "all");
                  setSelectedId(null);
                }}
                className="min-h-11 cursor-pointer rounded-lg border-0 bg-white px-3 text-sm text-ink shadow-card"
              >
                <option value="all">{t("nearby.all")}</option>
                {NEARBY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`nearby.${c}`)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </div>
      {selected ? (
        <aside
          data-place-panel
          aria-live="polite"
          className="z-10 shrink-0 border-t border-border bg-white p-4 sm:w-64 sm:border-s sm:border-t-0 sm:pt-16"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold break-words text-ink" dir="auto">{nameOf(selected)}</p>
            <button type="button" onClick={() => setSelectedId(null)} aria-label={t("common.close")} className="-me-2 -mt-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-paper-2">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <p className="mt-1 text-sm text-ink-2">{t(`nearby.${selected.category}`)}</p>
          <p className="mt-2 text-sm text-ink">
            {t(approximate ? "nearby.straightApprox" : "nearby.straight", { distance: formatDistance(selected.km, locale) })}
          </p>
        </aside>
      ) : null}
    </div>
  );
}
