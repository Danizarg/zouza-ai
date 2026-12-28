"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { clusterPin, pricePin } from "@/components/map/pins";
import { useMap } from "@/components/map/use-map";
import { useLocale, useT } from "@/lib/i18n/client";
import { clusterByPixels } from "@/lib/geo/nearby";
import { formatMoney } from "@/lib/listing-details";
import type { Listing } from "@/lib/types";
import type { Marker } from "maplibre-gl";
import { X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

export const hasPosition = (l: Listing): l is Listing & { latitude: number; longitude: number } =>
  typeof l.latitude === "number" && typeof l.longitude === "number";

function shortPrice(l: Listing, locale: string): string {
  const price = (l.mode === "buy" ? l.price_sale : l.price_monthly) ?? 0;
  const currency = l.currency ?? "EUR";
  if (price < 100_000) return formatMoney(price, currency, locale);
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, notation: "compact", maximumFractionDigits: 2 }).format(price);
  } catch {
    return formatMoney(price, currency, locale);
  }
}

/**
 * Search results as price pins. Labels that would overlap join into a count; clicking it zooms in,
 * or lists the homes when they share one spot. The selected home is always on top.
 */
export function ResultsMap({ listings }: { listings: Listing[] }) {
  const t = useT();
  const locale = useLocale();
  const container = useRef<HTMLDivElement>(null);
  const placed = useMemo(() => listings.filter(hasPosition), [listings]);
  const first = placed[0];
  const { ready, failed } = useMap(container, first ? [first.longitude, first.latitude] : [-3.7, 39.6], first ? 9 : 5);
  /** The homes in the panel: one when a price was picked, several when they share a spot. */
  const [picked, setPicked] = useState<string[]>([]);
  const markers = useRef<Marker[]>([]);
  const shownFor = useRef("");

  useEffect(() => {
    if (!ready) return;
    const { map, lib } = ready;
    const byId = new Map(placed.map((l) => [l.id, l]));

    const key = placed.map((l) => l.id).join();
    if (placed.length > 0 && shownFor.current !== key) {
      shownFor.current = key;
      const box = new lib.LngLatBounds();
      placed.forEach((l) => box.extend([l.longitude, l.latitude]));
      map.fitBounds(box, { padding: 70, maxZoom: 13, duration: 0 });
    }

    const draw = () => {
      markers.current.forEach((m) => m.remove());
      const groups = clusterByPixels(placed.map((l) => ({ id: l.id, ...map.project([l.longitude, l.latitude]) })));
      markers.current = groups.map((g) => {
        const homes = g.ids.map((id) => byId.get(id)!);
        const selected = g.ids.some((id) => picked.includes(id));
        if (homes.length === 1) {
          const home = homes[0];
          const price = shortPrice(home, locale);
          const el = pricePin(price, `${price}, ${home.title}`, selected);
          el.addEventListener("click", (e) => {
            e.stopPropagation();
            setPicked([home.id]);
          });
          const m = new lib.Marker({ element: el, anchor: "bottom" }).setLngLat([home.longitude, home.latitude]).addTo(map);
          el.style.zIndex = selected ? "3" : "1";
          return m;
        }
        const box = new lib.LngLatBounds();
        homes.forEach((h) => box.extend([h.longitude, h.latitude]));
        const el = clusterPin(homes.length, t("map.cluster", { n: homes.length }), selected);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          const sw = map.project(box.getSouthWest());
          const ne = map.project(box.getNorthEast());
          // Homes at (almost) the same place never come apart by zooming: list them instead.
          const together = Math.hypot(sw.x - ne.x, sw.y - ne.y) < 6;
          if (together || map.getZoom() >= 16.5) setPicked(g.ids);
          else map.fitBounds(box, { padding: 90, maxZoom: 17 });
        });
        el.style.zIndex = selected ? "3" : "2";
        const c = box.getCenter();
        return new lib.Marker({ element: el, anchor: "bottom" }).setLngLat(c).addTo(map);
      });
    };
    const clear = () => setPicked([]);
    draw();
    map.on("zoomend", draw);
    map.on("moveend", draw);
    map.on("resize", draw);
    map.on("click", clear);
    return () => {
      map.off("zoomend", draw);
      map.off("moveend", draw);
      map.off("resize", draw);
      map.off("click", clear);
    };
  }, [ready, placed, picked, locale, t]);

  const homes = picked.map((id) => placed.find((l) => l.id === id)).filter((l): l is (typeof placed)[number] => Boolean(l));
  const missing = listings.length - placed.length;

  return (
    <div>
      <div className="relative h-[70dvh] min-h-96 overflow-hidden rounded-xl border border-border bg-paper-2">
        <div ref={container} className="h-full w-full" dir="ltr" role="application" aria-label={t("map.results")} />
        {failed ? <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">{t("map.failed")}</p> : null}
        {homes.length > 0 ? (
          <div className="absolute inset-x-3 bottom-3 z-10 max-h-[60%] overflow-y-auto rounded-xl border border-border bg-white shadow-lift sm:inset-x-auto sm:start-3 sm:w-80">
            <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
              <p className="text-xs text-muted">{homes.length > 1 ? t("map.sameSpot", { n: homes.length }) : t("map.selected")}</p>
              <button type="button" onClick={() => setPicked([])} aria-label={t("common.close")} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-paper-2">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <ul className="divide-y divide-border">
              {homes.map((h) => (
                <li key={h.id}>
                  <Link href={`/property/${h.id}`} className="flex gap-3 p-3 hover:bg-paper-2">
                    <span className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-paper-2">
                      <Image src={h.images[0]} alt="" fill sizes="80px" className="object-cover" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{shortPrice(h, locale)}</span>
                      <span className="line-clamp-2 text-sm text-ink-2" dir="auto">{h.title}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <p className="mt-2 text-xs text-muted">
        {t("map.approximate")}
        {missing > 0 ? ` ${t("map.missing", { n: missing })}` : ""}
      </p>
    </div>
  );
}
