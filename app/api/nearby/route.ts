import { allowModelCall } from "@/lib/ai/rate-limit";
import { NEARBY_CATEGORIES, type NearbyCategory } from "@/lib/geo/nearby";
import { placesAround } from "@/lib/geo/server";
import { json, tooLarge } from "@/lib/suza/http";

/**
 * POST /api/nearby — places around up to 12 homes, from OpenStreetMap.
 *   JSON { points: [{ id, lat, lng }], categories: string[] }
 * Answers { places: { [id]: { [category]: Place[] | null } } }. null means that lookup failed:
 * callers must say it couldn't be checked, not that there is nothing there.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_POINTS = 12;

export async function POST(request: Request) {
  if (tooLarge(request, 8_000)) return json({ error: "too_large" }, 413);
  const body = (await request.json().catch(() => null)) as { points?: unknown; categories?: unknown } | null;
  const categories = NEARBY_CATEGORIES.filter((c) => Array.isArray(body?.categories) && body.categories.includes(c)) as NearbyCategory[];
  const points = (Array.isArray(body?.points) ? body.points : []).filter(
    (p): p is { id: string; lat: number; lng: number } =>
      typeof p?.id === "string" && p.id.length <= 120 &&
      typeof p.lat === "number" && Math.abs(p.lat) <= 90 &&
      typeof p.lng === "number" && Math.abs(p.lng) <= 180,
  );
  if (categories.length === 0 || points.length === 0 || points.length > MAX_POINTS) return json({ error: "bad_request" }, 400);
  if (!(await allowModelCall("nearby"))) return json({ error: "Too many requests." }, 429);

  return json({ places: await placesAround(points, categories) });
}
