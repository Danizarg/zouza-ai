import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { distanceKm, LOOKUP_RADIUS_KM, type GeoPoint, type NearbyCategory, type NearbyPlace, type PlacesByCategory } from "./nearby.ts";

/**
 * OpenStreetMap lookups through Photon: places around a point, and the rough position of an area.
 * The public Photon server is a shared, fair-use service that throttles bursts, so an answer is
 * stored in public.area_places and reused by everyone, only two requests run at once, and after
 * repeated failures lookups pause for a minute instead of keeping people waiting.
 * ZOUZA_PHOTON_URL points at a hosted or own Photon server when there is one.
 * No visitor data is sent: only a home's approximate position.
 */
const PHOTON = (process.env.ZOUZA_PHOTON_URL || "https://photon.komoot.io").replace(/\/$/, "");
const WEEK = 7 * 24 * 60 * 60;
const FRESH_MS = 90 * 24 * 60 * 60_000;

/** Reads need only the public key; writes need the server's own key and are skipped without it. */
function store(write: boolean): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = write ? process.env.SUPABASE_SERVICE_ROLE_KEY : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

let failures = 0;
let pausedUntil = 0;
const TAGS: Record<NearbyCategory, string[]> = {
  school: ["amenity:school", "amenity:kindergarten"],
  supermarket: ["shop:supermarket", "shop:convenience"],
  park: ["leisure:park"],
  transit: ["highway:bus_stop", "railway:station", "railway:halt", "railway:tram_stop", "railway:subway_entrance", "amenity:bus_station"],
  healthcare: ["amenity:hospital", "amenity:clinic", "amenity:doctors", "amenity:pharmacy"],
  food: ["amenity:cafe", "amenity:restaurant"],
  beach: ["natural:beach"],
};

interface Feature {
  geometry: { coordinates: [number, number] };
  properties: { osm_id?: number; osm_type?: string; name?: string; osm_value?: string; type?: string };
}

async function photon(path: string): Promise<Feature[] | null> {
  if (Date.now() < pausedUntil) return null;
  try {
    const res = await fetch(`${PHOTON}/${path}`, {
      headers: { accept: "application/json", "user-agent": "Zouza/1.0 (https://zouza.ai)" },
      signal: AbortSignal.timeout(5_000),
      next: { revalidate: WEEK },
    });
    if (!res.ok) throw new Error(`Photon ${res.status}`);
    const body = (await res.json()) as { features?: Feature[] };
    if (!Array.isArray(body.features)) throw new Error("Photon: unexpected answer");
    failures = 0;
    return body.features;
  } catch (e) {
    failures += 1;
    if (failures >= 3) {
      failures = 0;
      pausedUntil = Date.now() + 60_000;
      console.warn("[geo] place lookups paused for a minute:", e instanceof Error ? e.message : e);
    }
    return null;
  }
}

let active = 0;
const waiting: Array<() => void> = [];
/** At most two requests at a time from this instance. */
async function limited<T>(job: () => Promise<T>): Promise<T> {
  if (active >= 2) await new Promise<void>((resolve) => waiting.push(resolve));
  active += 1;
  try {
    return await job();
  } finally {
    active -= 1;
    waiting.shift()?.();
  }
}

type StoredPlace = Pick<NearbyPlace, "id" | "name" | "point">;

async function lookUp(at: GeoPoint, category: NearbyCategory): Promise<StoredPlace[] | null> {
  const tags = TAGS[category].map((t) => `osm_tag=${encodeURIComponent(t)}`).join("&");
  const features = await limited(() => photon(`reverse?lat=${at.lat}&lon=${at.lng}&radius=${LOOKUP_RADIUS_KM}&limit=12&${tags}`));
  if (!features) return null;
  const seen = new Set<string>();
  const places: StoredPlace[] = [];
  for (const f of features) {
    const [lng, lat] = f.geometry.coordinates;
    const name = f.properties.name ?? "";
    const key = name.toLowerCase() || `${lat},${lng}`;
    if (seen.has(key)) continue;
    seen.add(key);
    places.push({ id: `${f.properties.osm_type ?? "x"}/${f.properties.osm_id ?? key}`, name, point: { lat, lng } });
  }
  return places.sort((a, b) => distanceKm(at, a.point) - distanceKm(at, b.point)).slice(0, 6);
}

/**
 * The nearest places of each category for several homes, null for a category whose lookup failed.
 * Homes within about 100 m of each other share one stored answer.
 */
export async function placesAround(points: Array<GeoPoint & { id: string }>, categories: NearbyCategory[]): Promise<Record<string, PlacesByCategory>> {
  const areaOf = (p: GeoPoint) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
  const areas = [...new Set(points.map(areaOf))];
  const known = new Map<string, StoredPlace[]>();
  const stale = new Map<string, StoredPlace[]>();

  const { data } = (await store(false)?.from("area_places").select("area, category, places, checked_at").in("area", areas).in("category", categories)) ?? { data: null };
  for (const row of data ?? []) {
    const target = Date.now() - Date.parse(row.checked_at) < FRESH_MS ? known : stale;
    target.set(`${row.area}|${row.category}`, row.places as StoredPlace[]);
  }

  const fresh: Array<{ area: string; category: string; places: StoredPlace[]; checked_at: string }> = [];
  await Promise.all(
    areas.flatMap((area) =>
      categories
        .filter((c) => !known.has(`${area}|${c}`))
        .map(async (category) => {
          const [lat, lng] = area.split(",").map(Number);
          const found = await lookUp({ lat, lng }, category);
          const answer = found ?? stale.get(`${area}|${category}`);
          if (answer) known.set(`${area}|${category}`, answer);
          if (found) fresh.push({ area, category, places: found, checked_at: new Date().toISOString() });
        }),
    ),
  );
  if (fresh.length > 0) {
    const { error } = (await store(true)?.from("area_places").upsert(fresh)) ?? { error: null };
    if (error) console.warn("[geo] places not stored:", error.message);
  }

  return Object.fromEntries(
    points.map((p) => [
      p.id,
      Object.fromEntries(
        categories.map((category) => [
          category,
          known.get(`${areaOf(p)}|${category}`)?.map((place) => ({ ...place, category, km: distanceKm(p, place.point) })) ?? null,
        ]),
      ),
    ]),
  );
}

/** The middle of an area or town, or null. Only used as an approximate position, never an address. */
export async function locateArea(area: string, city: string, country: string): Promise<GeoPoint | null> {
  const clean = (s: string) => s.replace(/[\r\n]+/g, " ").trim().slice(0, 80);
  for (const q of [[area, city, country], [city, country]]) {
    const text = [...new Set(q.map(clean).filter(Boolean))].join(", ");
    if (!text) continue;
    const found = (await photon(`api/?q=${encodeURIComponent(text)}&limit=1`))?.[0];
    if (found) {
      const [lng, lat] = found.geometry.coordinates;
      return { lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) };
    }
  }
  return null;
}
