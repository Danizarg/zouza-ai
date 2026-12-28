"use client";

import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef, useState, type RefObject } from "react";

/** Free OpenStreetMap vector tiles, no key. Override with NEXT_PUBLIC_MAP_STYLE for a paid provider. */
const STYLE = process.env.NEXT_PUBLIC_MAP_STYLE || "https://tiles.openfreemap.org/styles/positron";

export type MapLibrary = typeof import("maplibre-gl");

/**
 * One MapLibre map in a container. The library loads on demand, so pages without a map never
 * download it. `failed` means no WebGL or no tiles: callers show the list instead.
 */
export function useMap(container: RefObject<HTMLDivElement | null>, center: [number, number], zoom: number) {
  const [map, setMap] = useState<{ map: MapLibreMap; lib: MapLibrary } | null>(null);
  const [failed, setFailed] = useState(false);
  const start = useRef({ center, zoom });

  useEffect(() => {
    let live = true;
    let created: MapLibreMap | null = null;
    import("maplibre-gl")
      .then((lib) => {
        if (!live || !container.current) return;
        // The bundler can't find MapLibre's worker by itself (their documented Turbopack setup).
        lib.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
        created = new lib.Map({
          container: container.current,
          style: STYLE,
          center: start.current.center,
          zoom: start.current.zoom,
          maxZoom: 17,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
        });
        created.touchZoomRotate.disableRotation();
        created.addControl(new lib.NavigationControl({ showCompass: false }), "bottom-right");
        setMap({ map: created, lib });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      created?.remove();
      setMap(null);
    };
  }, [container]);

  return { ready: map, failed };
}
