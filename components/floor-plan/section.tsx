"use client";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { normalizePlan } from "@/lib/floor-plan";
import type { Listing } from "@/lib/types";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useMemo, useState } from "react";

const FloorPlanViewer = dynamic(() => import("@/components/floor-plan/viewer").then((m) => m.FloorPlanViewer), { ssr: false });

/** For viewers: the original plan always, and the 3D view only once the owner approved it. */
export function FloorPlanSection({ listing, open = false }: { listing: Listing; open?: boolean }) {
  const t = useT();
  const [show, setShow] = useState(open);
  const plan = useMemo(() => (listing.floor_plan_model_status === "approved" ? normalizePlan(listing.floor_plan_model) : null), [listing]);
  if (!listing.floor_plan_url) return null;
  return (
    <section id="floor-plan">
      <h2 className="font-display text-xl font-semibold text-ink">{t("plan.title")}</h2>
      {plan ? (
        <div className="mt-4">
          {show ? (
            <FloorPlanViewer plan={plan} sizeM2={listing.size_m2} />
          ) : (
            <Button type="button" onClick={() => setShow(true)}>{t("plan3d.open")}</Button>
          )}
        </div>
      ) : null}
      <a href={listing.floor_plan_url} target="_blank" rel="noopener noreferrer" className="mt-4 block">
        <Image src={listing.floor_plan_url} alt={t("plan.original")} width={1000} height={750} unoptimized className="h-auto max-h-[32rem] w-full rounded-xl border border-border bg-white object-contain" />
        <span className="mt-1 block text-xs text-muted">{t("plan.original")}</span>
      </a>
    </section>
  );
}
