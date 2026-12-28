import { isAiEnabled, runVisionStructured } from "@/lib/ai/provider";
import { allowModelCall } from "@/lib/ai/rate-limit";
import { normalizePlan, PLAN_WIDTH, ROOM_KINDS, snapCorners } from "@/lib/floor-plan";
import { userIdFor } from "@/lib/photos/auth";
import { json, tooLarge } from "@/lib/suza/http";
import { z } from "zod";

/**
 * POST /api/floor-plan — a first draft of rooms, doors and windows read from a floor plan image.
 *   JSON { image: data: URL (JPEG/PNG/WebP), aspect: height / width }. Signed-in people only.
 * Answers { plan } or { plan: null, reason }. The draft is never shown to viewers as it is: the
 * owner corrects it over the original and approves it. Uses nothing but the image.
 * ZOUZA_FLOORPLAN_MODEL picks a stronger vision model than the site's default.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 90;

const MAX_IMAGE = 3_500_000;

const SYSTEM = `You read architectural floor plan drawings and return the layout as coordinates.
Coordinates: x from 0 (left edge of the image) to ${PLAN_WIDTH} (right edge), y down from 0 at the top edge, in the SAME unit as x.
Return every room as a closed outline of its corners, in order, following the inner face of its walls. Neighbouring rooms share the same wall line. Use as few corners as the shape needs.
Return doors and windows as short segments lying on the wall they belong to.
Use only what is drawn. Do not add rooms, doors or windows that are not visible. Use the printed room names; leave the name empty if there is none.
If the plan prints a dimension, copy one clear example exactly as printed with the two points it spans. Never estimate a dimension.
Set is_floor_plan to false if the image is not a floor plan, and unclear to a short note about anything you could not read.`;

const point = z.array(z.number()).length(2);
const schema = z.object({
  is_floor_plan: z.boolean(),
  rooms: z.array(z.object({ name: z.string(), kind: z.enum(ROOM_KINDS), points: z.array(point) })),
  openings: z.array(z.object({ kind: z.enum(["door", "window"]), a: point, b: point })),
  printed_dimension: z.object({ metres: z.number(), a: point, b: point }).nullable(),
  unclear: z.string().nullable(),
});

export async function POST(request: Request) {
  if (!(await userIdFor(request))) return json({ error: "sign_in" }, 401);
  if (tooLarge(request, MAX_IMAGE + 2_000)) return json({ error: "too_large" }, 413);
  const body = (await request.json().catch(() => null)) as { image?: unknown; aspect?: unknown } | null;
  const image = typeof body?.image === "string" ? body.image : "";
  const aspect = typeof body?.aspect === "number" && body.aspect > 0.1 && body.aspect < 10 ? body.aspect : 0;
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > MAX_IMAGE || !aspect) return json({ error: "bad_request" }, 400);
  if (!isAiEnabled()) return json({ plan: null, reason: "not_configured" });
  if (!(await allowModelCall("generate"))) return json({ error: "Too many requests." }, 429);

  const read = await runVisionStructured({
    system: SYSTEM,
    text: `The image is ${PLAN_WIDTH} units wide and ${Math.round(PLAN_WIDTH * aspect)} units high. Read this floor plan.`,
    images: [image],
    schema,
    schemaName: "floor_plan",
    detail: "high",
    model: process.env.ZOUZA_FLOORPLAN_MODEL,
    maxTokens: 12_000,
  });
  if (!read) return json({ plan: null, reason: "failed" });
  if (!read.is_floor_plan) return json({ plan: null, reason: "not_a_plan" });
  const plan = normalizePlan({ ...read, aspect, metres_per_unit: null });
  if (!plan) return json({ plan: null, reason: "unreadable" });
  // A printed dimension is offered to the owner as a suggestion, never applied by itself.
  const d = read.printed_dimension;
  const span = d ? Math.hypot(d.a[0] - d.b[0], d.a[1] - d.b[1]) : 0;
  return json({
    plan: snapCorners(plan),
    suggestion: d && span > 20 && d.metres > 0.3 && d.metres < 60 ? { metres: d.metres, a: d.a, b: d.b } : null,
    unclear: read.unclear?.slice(0, 300) || null,
  });
}
