import { T } from "@/components/t";
import type { AuthorizationRow, CheckRow, DocumentRow } from "@/components/verification/labels";
import { OwnerVerification } from "@/components/verification/owner-verification";
import { requireViewer } from "@/lib/auth/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Verification", robots: { index: false } };

export default async function VerificationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer(`/dashboard/listings/${id}/verification`);
  const supabase = await getSupabaseServerClient();
  if (!viewer || !supabase || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: listing } = await supabase.from("listings").select("*").eq("id", id).maybeSingle();
  if (!listing || listing.owner_id !== viewer.id) notFound();
  const [checks, documents, authorization] = await Promise.all([
    supabase.from("verification_checks").select("id, listing_id, kind, status, message, submitted_at, decided_at").eq("listing_id", id),
    supabase.from("verification_documents").select("id, kind, path, file_name, uploaded_at").eq("listing_id", id).order("uploaded_at"),
    supabase.from("listing_authorizations").select("owner_details, agency_details, authority, property_details").eq("listing_id", id).maybeSingle(),
  ]);
  return (
    <div className="container-page max-w-3xl py-8 md:py-10">
      <Link href={`/dashboard/listings/${id}`} className="text-sm font-medium text-brand-600 hover:text-brand-700"><T k="listing.edit" /></Link>
      <h1 className="mt-2 text-2xl font-semibold text-ink sm:text-3xl"><T k="verify.title" /></h1>
      <p className="mt-1 text-sm text-muted rtl:text-right" dir="auto">{listing.title}</p>
      <p className="mt-3 mb-6 max-w-2xl text-sm text-ink-2"><T k="verify.intro" /></p>
      {checks.error ? (
        <p className="rounded-xl border border-border bg-paper-2 p-5 text-sm text-ink-2"><T k="verify.unavailable" /></p>
      ) : (
        <OwnerVerification
          listingId={id}
          userId={viewer.id}
          listerType={listing.lister_type === "agent" ? "agent" : "owner"}
          checks={(checks.data ?? []) as CheckRow[]}
          documents={(documents.data ?? []) as DocumentRow[]}
          authorization={(authorization.data as AuthorizationRow | null) ?? null}
        />
      )}
    </div>
  );
}
