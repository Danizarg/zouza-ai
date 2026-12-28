import { ListingEditForm, type EditableRow } from "@/components/listing-editor/listing-edit-form";
import type { ManagedPhoto } from "@/components/listing-editor/photo-manager";
import { getMyEntitlements } from "@/app/actions";
import { requireViewer } from "@/lib/auth/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Edit listing", robots: { index: false } };

interface PageProps {
  params: Promise<{ id: string }>;
}

/** The owner's editor for one listing (drafts included). Read through row-level security as them. */
export default async function EditListingPage({ params }: PageProps) {
  const { id } = await params;
  const viewer = await requireViewer(`/dashboard/listings/${id}`);
  const supabase = await getSupabaseServerClient();
  if (!viewer || !supabase || !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { data } = await supabase.from("listings").select("*, listing_images(*)").eq("id", id).maybeSingle();
  if (!data || data.owner_id !== viewer.id) notFound();

  const entitlements = await getMyEntitlements();
  const images = ((data.listing_images ?? []) as Array<Record<string, unknown>>)
    .slice()
    .sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
  const photos: ManagedPhoto[] = images.map((i) => ({
    id: String(i.id),
    url: String(i.url),
    category: typeof i.category === "string" ? i.category : null,
    cover: i.is_cover === true,
    kind: typeof i.kind === "string" ? i.kind : "photo",
    source_image_id: typeof i.source_image_id === "string" ? i.source_image_id : null,
  }));
  const { listing_images: _images, ...row } = data;
  void _images;

  return (
    <div className="container-page max-w-3xl py-8 md:py-10">
      <ListingEditForm
        row={{ ...(row as EditableRow), plan_photos: entitlements.photos, plan_can_stage: entitlements.aiStaging }}
        photos={photos}
      />
    </div>
  );
}
