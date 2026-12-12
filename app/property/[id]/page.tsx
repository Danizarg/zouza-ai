import { ListingDetail } from "@/components/listing/listing-detail";
import { LocalListingView } from "@/components/listing/local-listing-view";
import { getViewer } from "@/lib/auth/server";
import { getListingById, getReviews } from "@/lib/listings";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing) return { title: "Property" };
  return {
    title: listing.title,
    description: listing.summary,
    openGraph: {
      title: listing.title,
      description: listing.summary,
      images: listing.images.slice(0, 1),
    },
  };
}

export default async function PropertyPage({ params }: PageProps) {
  const { id } = await params;
  const listing = await getListingById(id);

  if (!listing) {
    // Listings kept in the browser only exist in demo mode.
    if (isSupabaseConfigured()) notFound();
    return <LocalListingView id={id} />;
  }

  const [viewer, reviews] = await Promise.all([getViewer(), getReviews(listing.id)]);

  return <ListingDetail listing={listing} reviews={reviews} viewerId={viewer?.id ?? null} />;
}
