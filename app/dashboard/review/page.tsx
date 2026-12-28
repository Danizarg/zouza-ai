import { T } from "@/components/t";
import type { AuthorizationRow, CheckRow, DocumentRow } from "@/components/verification/labels";
import { ReviewQueue, type ReviewItem } from "@/components/verification/review-queue";
import { requireViewer } from "@/lib/auth/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Verification review", robots: { index: false } };

/** Staff only. The database decides who that is; everyone else gets a plain 404. */
export default async function ReviewPage() {
  const viewer = await requireViewer("/dashboard/review");
  const supabase = await getSupabaseServerClient();
  if (!viewer || !supabase) notFound();
  const { data: reviewer } = await supabase.rpc("is_reviewer");
  if (reviewer !== true) notFound();

  const { data: queue } = await supabase
    .from("verification_checks")
    .select("id, listing_id, kind, status, message, submitted_at, decided_at")
    .in("status", ["submitted", "in_review"])
    .order("submitted_at")
    .limit(50);
  const checks = (queue ?? []) as CheckRow[];
  const ids = [...new Set(checks.map((c) => c.listing_id))];
  // A draft isn't readable by staff through the listing rules, so its title may be missing.
  const [listings, documents, forms, all] = ids.length
    ? await Promise.all([
        supabase.from("listings").select("id, title, address_area, city, country, owner_name, lister_type").in("id", ids),
        supabase.from("verification_documents").select("id, listing_id, kind, path, file_name, uploaded_at").in("listing_id", ids),
        supabase.from("listing_authorizations").select("listing_id, owner_details, agency_details, authority, property_details").in("listing_id", ids),
        supabase.from("verification_checks").select("id, listing_id, kind, status").in("listing_id", ids),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const items: ReviewItem[] = checks.map((c) => ({
    ...c,
    listing: ((listings.data ?? []).find((l) => l.id === c.listing_id) as ReviewItem["listing"]) ?? null,
    documents: ((documents.data ?? []) as (DocumentRow & { listing_id: string })[]).filter((d) => d.listing_id === c.listing_id),
    authorization: ((forms.data ?? []).find((f) => f.listing_id === c.listing_id) as AuthorizationRow | undefined) ?? null,
    others: ((all.data ?? []) as CheckRow[]).filter((o) => o.listing_id === c.listing_id && o.id !== c.id),
  }));
  return (
    <div className="container-page max-w-4xl py-8 md:py-10">
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl"><T k="review.title" /></h1>
      <p className="mt-1 mb-6 max-w-2xl text-sm text-muted"><T k="review.intro" /></p>
      <ReviewQueue items={items} />
    </div>
  );
}
