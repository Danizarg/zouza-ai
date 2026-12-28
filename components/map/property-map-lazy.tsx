"use client";

import dynamic from "next/dynamic";

/** The map only exists in the browser, and only loads when a listing has a position. */
export const PropertyMap = dynamic(() => import("@/components/map/property-map").then((m) => m.PropertyMap), {
  ssr: false,
  loading: () => <div className="mt-4 h-80 animate-pulse rounded-xl bg-paper-2" aria-hidden />,
});
