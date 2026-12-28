import { isAiEnabled, runVisionStructured } from "@/lib/ai/provider";
import { allowModelCall } from "@/lib/ai/rate-limit";
import { PHOTO_CATEGORIES, asPhotoCategory } from "@/lib/listing-details";
import { userIdFor } from "@/lib/photos/auth";
import { json } from "@/lib/suza/http";
import { z } from "zod";

/**
 * POST /api/photos/classify — what room each listing photo shows, to order the gallery.
 *
 *   JSON { images: string[] }: small JPEG data: URLs (the client shrinks to about 384 px), or
 *   https URLs of photos already stored on zouza.ai or Supabase Storage. At most 40.
 *   Auth: session cookie, or `Authorization: Bearer <token>` from the app.
 *
 * Answers { categories: (category | null)[] } in the same order, or { categories: [] } when no
 * model is configured or the budget is spent (the client then keeps the upload order).
 * The labels organise the gallery only; they are never stored as property facts.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMAGES = 40;
const MAX_DATA_URL = 400_000; // ~300 KB of JPEG per thumbnail

const ALLOWED_HOSTS = [/^https:\/\/(www\.)?zouza\.ai\/photos\//, /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\//];

const SYSTEM = `You label real-estate listing photos by what they show, to order a gallery. For each image, in order, return exactly one category:
facade_view: the building's exterior or façade, or a standout view from the property (sea, mountains, skyline)
entrance: entrance door, hallway, lobby, entry area
living_room: living or lounge area, including a combined living-dining room
kitchen: kitchen, including an open kitchen
terrace_garden: private terrace, balcony, patio or garden
bedroom: bedroom
complex_area: the residential complex (urbanización), its communal grounds, or the surrounding streets and area
pool: swimming pool
parking: garage, parking space, car port
bathroom: bathroom or toilet
other: anything else (floor plans, documents, details, unclear images)
Label only what is visible. Do not infer who may use a pool or garden, or anything else about the property.`;

const schema = z.object({
  labels: z.array(z.object({ index: z.number().int(), category: z.enum(PHOTO_CATEGORIES) })),
});

export async function POST(request: Request) {
  if (!(await userIdFor(request))) return json({ error: "sign_in" }, 401);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const images = (body as { images?: unknown })?.images;
  if (!Array.isArray(images) || images.length === 0 || images.length > MAX_IMAGES) return json({ error: "bad_request" }, 400);
  const valid = images.every(
    (u) =>
      typeof u === "string" &&
      ((u.startsWith("data:image/") && u.length <= MAX_DATA_URL) || ALLOWED_HOSTS.some((re) => re.test(u))),
  );
  if (!valid) return json({ error: "bad_request" }, 400);

  if (!isAiEnabled() || !(await allowModelCall("photo"))) return json({ categories: [] });

  const result = await runVisionStructured({
    system: SYSTEM,
    text: `There are ${images.length} photos, numbered 0 to ${images.length - 1} in the order given. Label each one.`,
    images: images as string[],
    schema,
    schemaName: "photo_labels",
  });
  if (!result) return json({ categories: [] });
  const categories: (string | null)[] = images.map(() => null);
  for (const l of result.labels) {
    if (l.index >= 0 && l.index < images.length) categories[l.index] = asPhotoCategory(l.category);
  }
  return json({ categories });
}
