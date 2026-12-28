import { editImage } from "@/lib/ai/provider";
import { allowModelCall } from "@/lib/ai/rate-limit";
import { asPlanId, can } from "@/lib/billing/entitlements";
import { userIdFor } from "@/lib/photos/auth";
import { PHOTO_ORIGIN, photoUrl, putPhoto, r2Configured } from "@/lib/r2";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { json } from "@/lib/suza/http";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

/**
 * POST /api/photos/stage — an AI-staged or AI-redesigned version of one listing photo.
 *
 *   JSON { listing_id, image_id, prompt, mode: "virtually_staged" | "ai_redesigned" }
 *   Auth: session cookie, or `Authorization: Bearer <token>` from the app.
 *
 * Pro plan and above (checked here, and again by the database when the owner publishes the result).
 * The original photo is never touched. The result is stored in the owner's R2 folder and returned
 * as { url }; nothing is shown to viewers until the owner publishes it, and then it is labelled.
 *
 * 401 signed out, 403 { error: "plan_required" }, 404 not the owner's photo, 429 budget spent,
 * 502 the image model failed, 503 storage or model not configured.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const PHOTO_HOSTS = [/^https:\/\/(www\.)?zouza\.ai\/photos\//, /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\//];
const MAX_SOURCE = 8 * 1024 * 1024;

const INSTRUCTIONS: Record<string, string> = {
  virtually_staged:
    "Virtually stage this real-estate photo: add furniture and decor as described. Keep the room exactly as it is: the same walls, windows, doors, floor, ceiling, fixed fittings, view, light direction and camera angle. Do not add or remove windows, doors or built-in features, and do not change the room's size or shape.",
  ai_redesigned:
    "Redesign the interior in this real-estate photo as described (finishes, colours, furniture). Keep the room's structure exactly as it is: the same walls, windows, doors, ceiling height, view and camera angle. Do not add or remove windows, doors or rooms, and do not change the room's size or shape.",
};

async function clientFor(request: Request) {
  const bearer = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (bearer && url && anon) {
    return createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
  }
  return getSupabaseServerClient();
}

export async function POST(request: Request) {
  if (!r2Configured() || !process.env.OPENAI_API_KEY) return json({ error: "not_configured" }, 503);
  const userId = await userIdFor(request);
  if (!userId) return json({ error: "sign_in" }, 401);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const listingId = String(body?.listing_id ?? "");
  const imageId = String(body?.image_id ?? "");
  const prompt = String(body?.prompt ?? "").trim().slice(0, 800);
  const mode = body?.mode === "ai_redesigned" ? "ai_redesigned" : "virtually_staged";
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(listingId) || !uuid.test(imageId) || prompt.length < 3) return json({ error: "bad_request" }, 400);

  const supabase = await clientFor(request);
  if (!supabase) return json({ error: "not_configured" }, 503);

  // Read as the person: row-level security only returns their own drafts; we also check ownership.
  const { data: listing } = await supabase.from("listings").select("id, owner_id").eq("id", listingId).maybeSingle();
  if (!listing || listing.owner_id !== userId) return json({ error: "not_found" }, 404);
  const { data: plan } = await supabase.rpc("plan_of", { person: userId });
  if (!can(asPlanId(plan), "ai_staging")) return json({ error: "plan_required" }, 403);

  const { data: image } = await supabase.from("listing_images").select("id, url, listing_id").eq("id", imageId).maybeSingle();
  if (!image || image.listing_id !== listingId) return json({ error: "not_found" }, 404);
  if (!image.url.startsWith(`${PHOTO_ORIGIN}/photos/`) && !PHOTO_HOSTS.some((re) => re.test(image.url))) return json({ error: "bad_source" }, 400);

  if (!(await allowModelCall("stage"))) return json({ error: "Too many requests." }, 429);

  const source = await fetch(image.url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!source?.ok) return json({ error: "source_unavailable" }, 502);
  const mime = (source.headers.get("content-type") ?? "image/jpeg").split(";")[0];
  const bytes = new Uint8Array(await source.arrayBuffer());
  if (bytes.length > MAX_SOURCE || !/^image\/(jpeg|png|webp)$/.test(mime)) return json({ error: "bad_source" }, 400);

  const edited = await editImage({ image: bytes, mime, prompt: `${INSTRUCTIONS[mode]}\n\nThe owner asks: ${prompt}` });
  if (!edited) return json({ error: "model_failed" }, 502);

  const key = `${userId}/${listingId}/edit-${randomBytes(6).toString("hex")}.png`;
  try {
    await putPhoto(key, edited, "image/png");
  } catch (e) {
    console.warn("[photos/stage] R2 write failed", e);
    return json({ error: "storage_unavailable" }, 502);
  }
  return json({ url: photoUrl(key), mode });
}
