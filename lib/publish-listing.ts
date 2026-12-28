import { translate } from "@/lib/i18n/core";
import { buildListing, NO_PHOTO_IMAGE, toListingRow } from "@/lib/build-listing";
import { asPhotoCategory, publishBlockerFromError } from "@/lib/listing-details";
import { isMissingColumnError, withoutDetailsColumns, type DetailsValue } from "@/lib/listing-draft";
import { photoIsAllowed } from "@/lib/screen-photo";
import { shrinkPhoto } from "@/lib/shrink-photo";
import type { GeneratedListingContent, Listing, ListingFacts } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PublishResult =
  | { ok: true; listing: Listing }
  /** `blocker`: one of the publish-check keys (migration 0016); the caller shows it translated. */
  | { ok: false; error: string; needsSignIn?: boolean; blocker?: string };

const BUCKET = "listing-images";
const MAX_FEATURES = 30;

type Stored = { url: string } | { refused: true } | null;

/** One photo into R2 through our own server. null means "use Supabase Storage instead". */
async function storeInR2(file: File, listingId: string, index: number): Promise<Stored> {
  try {
    const form = new FormData();
    form.append("photo", file, file.name);
    form.append("listing", listingId);
    form.append("index", String(index));
    const res = await fetch("/api/photos/upload", { method: "POST", body: form, signal: AbortSignal.timeout(60_000) });
    if (res.status === 422) return { refused: true };
    if (!res.ok) return null;
    const { url } = (await res.json()) as { url?: string };
    return url ? { url } : null;
  } catch {
    return null;
  }
}

/** Best effort: take back everything a failed publish stored. */
async function abandon(supabase: SupabaseClient, listingId: string, r2Urls: string[], paths: string[]) {
  await supabase.from("listings").delete().eq("id", listingId);
  if (r2Urls.length > 0) {
    await fetch("/api/photos/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ urls: r2Urls }),
    }).catch(() => null);
  }
  if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths).catch(() => null);
}

function describe(error: { code?: string; message?: string } | null, locale: string): string {
  switch (error?.code) {
    case "23514":
      if (error.message?.includes("listing_limit")) {
        return translate(locale, "errors.listingLimitDashboard");
      }
      return error.message?.includes("content_rejected")
        ? translate(locale, "errors.contentRejectedPublish")
        : translate(locale, "errors.invalidValue");
    case "42501":
      return translate(locale, "errors.publishPermission");
    default:
      return error?.message
        ? translate(locale, "errors.publishWithReason", { reason: error.message })
        : translate(locale, "errors.publishFailed");
  }
}

/**
 * Publishes under the signed-in owner, in the browser, through row-level security:
 * the listing row first (the database assigns the id, slug and owner name), then the photos
 * into the owner's own folder of the public bucket, then the image and feature rows.
 *
 * Nothing is faked: if the listing cannot be written the caller gets the reason, not a local
 * copy that looks published.
 */
export async function publishListing(
  supabase: SupabaseClient,
  input: {
    facts: ListingFacts;
    content: GeneratedListingContent;
    photos: File[];
    /** Photo categories in the same order as `photos` (Zouza's sort), and which one is the cover. */
    categories?: (string | null)[];
    coverIndex?: number;
    /** Approximate position of the area, for the map. */
    position?: { lat: number; lng: number } | null;
    details?: DetailsValue;
    locale?: string;
    /** "draft" keeps it private and editable from the dashboard. */
    status?: "published" | "draft";
  },
): Promise<PublishResult> {
  const locale = input.locale ?? "en";
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: translate(locale, "errors.signInToPublish"), needsSignIn: true };

  const draft = buildListing(input.facts, input.content, [], user.id, input.details, {
    locale: input.locale,
    status: input.status ?? "published",
  });

  if (input.position) {
    draft.latitude = input.position.lat;
    draft.longitude = input.position.lng;
  }
  const row = toListingRow(draft, user.id);
  let { data: inserted, error } = await supabase
    .from("listings")
    .insert(row)
    .select("id, slug, owner_name, created_at, updated_at")
    .single();
  if (error && isMissingColumnError(error)) {
    // The database doesn't have migration 0015 yet: publish what it can store. Rent-to-own terms
    // can't be stored, and without them the home would look like an ordinary rental.
    if (draft.rent_to_own) return { ok: false, error: translate(locale, "errors.rentToOwnUnavailable") };
    console.warn("[publish] listing details not stored, migration 0015 missing:", error.message);
    ({ data: inserted, error } = await supabase
      .from("listings")
      .insert(withoutDetailsColumns(row))
      .select("id, slug, owner_name, created_at, updated_at")
      .single());
  }
  if (error || !inserted) {
    const blocker = publishBlockerFromError(error?.message);
    return { ok: false, error: describe(error, locale), blocker: blocker ?? undefined };
  }

  const urls: string[] = [];
  /** For each stored URL, the index of the photo it came from. */
  const stored: number[] = [];
  const r2Urls: string[] = [];
  const paths: string[] = [];
  for (const [i, original] of input.photos.entries()) {
    // Shrunk first: a phone picture is 3-8 MB, a listing needs about 0.3 MB.
    const file = await shrinkPhoto(original);
    const saved = await storeInR2(file, inserted.id, i);
    if (saved && "refused" in saved) {
      await abandon(supabase, inserted.id, r2Urls, paths);
      return { ok: false, error: translate(locale, "errors.photoRefused", { n: i + 1 }) };
    }
    if (saved) {
      urls.push(saved.url);
      stored.push(i);
      r2Urls.push(saved.url);
      continue;
    }

    // Our photo storage didn't answer: Supabase Storage keeps the listing publishable.
    if (!(await photoIsAllowed(file))) {
      await abandon(supabase, inserted.id, r2Urls, paths);
      return { ok: false, error: translate(locale, "errors.photoRefused", { n: i + 1 }) };
    }
    const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${user.id}/${inserted.id}/${String(i).padStart(2, "0")}-${Date.now().toString(36)}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (uploadError) {
      console.warn("[publish] photo skipped:", uploadError.message);
      continue;
    }
    paths.push(path);
    stored.push(i);
    urls.push(supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
  }

  if (urls.length > 0) {
    // `urls` follows `photos` order except for photos skipped on upload failure; categories are
    // matched by the stored index, which only skips forward.
    const rows = urls.map((url, sort_order) => ({
      listing_id: inserted.id,
      url,
      sort_order,
      category: asPhotoCategory(input.categories?.[stored[sort_order]]),
      category_source: input.categories?.[stored[sort_order]] ? "ai" : null,
      is_cover: stored[sort_order] === (input.coverIndex ?? 0),
    }));
    let { error: imagesError } = await supabase.from("listing_images").insert(rows);
    if (imagesError && isMissingColumnError(imagesError)) {
      ({ error: imagesError } = await supabase
        .from("listing_images")
        .insert(rows.map(({ listing_id, url, sort_order }) => ({ listing_id, url, sort_order }))));
    }
    if (imagesError) console.warn("[publish] image rows failed:", imagesError.message);
  }

  const features = draft.features
    .map((label) => label.trim())
    .filter(Boolean)
    .slice(0, MAX_FEATURES);
  if (features.length > 0) {
    const { error: featuresError } = await supabase
      .from("listing_features")
      .insert(features.map((label) => ({ listing_id: inserted.id, label })));
    if (featuresError) console.warn("[publish] feature rows failed:", featuresError.message);
  }

  return {
    ok: true,
    listing: {
      ...draft,
      id: inserted.id,
      slug: inserted.slug ?? draft.slug,
      owner_name: inserted.owner_name || draft.owner_name,
      images: urls.length > 0 ? urls : [NO_PHOTO_IMAGE],
      photos: urls.map((url, sort_order) => ({
        url,
        sort_order,
        category: asPhotoCategory(input.categories?.[stored[sort_order]]),
        is_cover: stored[sort_order] === (input.coverIndex ?? 0),
      })),
      features,
      created_at: inserted.created_at ?? draft.created_at,
      updated_at: inserted.updated_at ?? draft.updated_at,
    },
  };
}
