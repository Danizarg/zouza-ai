import { allowModelCall } from "@/lib/ai/rate-limit";
import { json, tooLarge } from "@/lib/suza/http";
import OpenAI from "openai";

/**
 * POST /api/photos/screen — checks one listing photo before it is published,
 * with OpenAI's moderation model (free). Send either
 *   multipart/form-data with `photo` (JPEG, PNG, WebP or GIF, up to 4 MB), or
 *   JSON { url } of a photo already in the listing-images bucket.
 *
 * Answer: { checked, allowed, categories }. Block a photo only on
 * `allowed: false`. `checked: false` means no verdict (no key, or the service
 * failed): publishing goes on, and reports catch what slips through.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const unchecked = () => json({ checked: false, allowed: true, categories: [] });

export async function POST(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  let imageUrl: string;

  if (type.startsWith("application/json")) {
    if (tooLarge(request, 4_000)) return json({ error: "Request too large." }, 413);
    const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
    const bucket = `${SUPABASE_URL}/storage/v1/object/public/listing-images/`;
    // Only our own bucket, so this can't be used to screen arbitrary images.
    if (!SUPABASE_URL || typeof body?.url !== "string" || body.url.length > 1_000 || !body.url.startsWith(bucket)) {
      return json({ error: "Expected the URL of a listing photo." }, 400);
    }
    imageUrl = body.url;
  } else {
    if (tooLarge(request, MAX_BYTES + 4_000)) return json({ error: "Photo too large." }, 413);
    const form = await request.formData().catch(() => null);
    const photo = form?.get("photo");
    if (!(photo instanceof File) || photo.size === 0) return json({ error: "Missing `photo` file." }, 400);
    if (photo.size > MAX_BYTES) return json({ error: "Photo too large." }, 413);
    // React Native sometimes sends no type; the app only uploads JPEG.
    const mime = TYPES.includes(photo.type) ? photo.type : "image/jpeg";
    imageUrl = `data:${mime};base64,${Buffer.from(await photo.arrayBuffer()).toString("base64")}`;
  }

  if (!process.env.OPENAI_API_KEY) return unchecked();
  if (!(await allowModelCall("photo"))) return json({ error: "Too many requests." }, 429);

  try {
    const result = await new OpenAI({ maxRetries: 1, timeout: 20_000 }).moderations.create({
      model: process.env.ZOUZA_MODERATION_MODEL || "omni-moderation-latest",
      input: [{ type: "image_url", image_url: { url: imageUrl } }],
    });
    const verdict = result.results[0];
    if (!verdict) return unchecked();
    const categories = Object.entries(verdict.categories)
      .filter(([, hit]) => hit)
      .map(([name]) => name);
    return json({ checked: true, allowed: !verdict.flagged, categories });
  } catch (e) {
    console.warn("[photos/screen] failed", e);
    return unchecked();
  }
}
