import { FloorPlanSection } from "@/components/floor-plan/section";
import { T } from "@/components/t";
import { getListingById } from "@/lib/listings";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "3D view", robots: { index: false } };

/** The floor plan and its 3D walk on a page of their own: where the app's button leads. */
export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing?.floor_plan_url) notFound();
  return (
    <div className="container-page max-w-5xl py-6">
      <Link href={`/property/${listing.id}`} className="text-sm font-medium text-brand-600 hover:text-brand-700"><T k="plan3d.toListing" /></Link>
      <h1 className="mt-1 mb-6 text-xl font-semibold text-ink" dir="auto">{listing.title}</h1>
      <FloorPlanSection listing={listing} open />
    </div>
  );
}
