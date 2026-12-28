import { NO_PHOTO_IMAGE } from "@/lib/build-listing";
import { getMockListing, getMockReviews, MOCK_LISTINGS } from "@/lib/mock-data";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  asPhotoCategory,
  normalizeAmenities,
  normalizeCharges,
  normalizeConfirmations,
  normalizeRentToOwn,
} from "@/lib/listing-details";
import type { Listing, ListingMode, ListingPhoto, Review } from "@/lib/types";

export type { ListingFilters, SortOption } from "@/lib/listing-filters";
export { applyFilters, sortListings } from "@/lib/listing-filters";

/** The columns and joins every listing read asks for. */
// listing_images(*) rather than named columns: works before and after migration 0015 adds
// category, is_cover and kind.
export const LISTING_SELECT = "*, listing_images(*), listing_features(label)";

/**
 * Server-only data access — imports `next/headers` via the Supabase server
 * client, so this module must only be imported from Server Components.
 * Client components needing filter/sort helpers should import from
 * `lib/listing-filters` instead.
 *
 * With a database configured only real listings are ever returned: an empty or
 * unreachable database gives an empty site, never the demo homes. The demo homes
 * belong to mock mode (no Supabase variables).
 */
export async function getPublishedListings(): Promise<Listing[]> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return MOCK_LISTINGS;
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error("[listings] published:", error.message);
    return [];
  }
  return (data as ListingRow[]).map(rowToListing);
}

export async function getListings(mode: ListingMode): Promise<Listing[]> {
  return (await getPublishedListings()).filter((l) => l.mode === mode);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getListingById(id: string): Promise<Listing | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return getMockListing(id) ?? null;
  // Comparing the uuid column with a slug is a database error, so pick the column first.
  const { data } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq(UUID.test(id) ? "id" : "slug", id)
    .maybeSingle();
  return data ? rowToListing(data as ListingRow) : null;
}

export async function getReviews(listingId: string): Promise<Review[]> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return getMockReviews(listingId);
  const { data } = await supabase
    .from("reviews")
    .select("id, listing_id, author_id, author_name, rating, comment, created_at")
    .eq("listing_id", listingId)
    .order("created_at", { ascending: false })
    .limit(50);
  return (data ?? []) as Review[];
}

/* Row shape coming back from Supabase with joined relations. */
export interface ListingRow extends Omit<Listing, "images" | "features" | "photos"> {
  listing_images?: Array<{
    id?: string;
    url: string;
    sort_order: number;
    category?: string | null;
    is_cover?: boolean | null;
    kind?: string | null;
    source_image_id?: string | null;
  }> | null;
  listing_features?: Array<{ label: string }> | null;
}

export function rowToListing(row: ListingRow): Listing {
  const { listing_images, listing_features, ...rest } = row;
  const sorted = (listing_images ?? []).slice().sort((a, b) => a.sort_order - b.sort_order);
  const photos: ListingPhoto[] = sorted.map((i) => ({
    id: i.id,
    url: i.url,
    sort_order: i.sort_order,
    category: asPhotoCategory(i.category),
    is_cover: i.is_cover === true,
    kind: i.kind === "virtually_staged" || i.kind === "ai_redesigned" ? i.kind : "photo",
    source_image_id: i.source_image_id ?? null,
  }));
  // The cover leads (cards and the first gallery slot); the rest keep the owner's order.
  const cover = photos.find((p) => p.is_cover);
  const ordered = cover ? [cover, ...photos.filter((p) => p !== cover)] : photos;
  const images = ordered.map((p) => p.url);
  return {
    ...rest,
    // The app also publishes stays and "live" homes; the website shows both as rentals.
    mode: rest.mode === "buy" ? "buy" : "rent",
    // Cards and the gallery index images[0]; a listing with no photos must still render.
    images: images.length > 0 ? images : [NO_PHOTO_IMAGE],
    photos: ordered,
    features: (listing_features ?? []).map((f) => f.label),
    amenities: normalizeAmenities(rest.amenities),
    upfront_charges: normalizeCharges(rest.upfront_charges),
    rent_to_own: normalizeRentToOwn(rest.rent_to_own),
    confirmations: normalizeConfirmations(rest.confirmations),
  };
}
