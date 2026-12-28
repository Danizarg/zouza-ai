import { isAiEnabled, runStructured } from "@/lib/ai/provider";
import { allowModelCall } from "@/lib/ai/rate-limit";
import { json, tooLarge } from "@/lib/suza/http";
import { z } from "zod";

/**
 * POST /api/suza/plan — model-backed planning for Zouza in the Zouza app.
 *
 * { message, context } in; { reply, actions, question } out. The app checks
 * every action again before acting on it, so a bad answer can never do more
 * than the action vocabulary allows. Place names are geocoded here with Photon
 * (OpenStreetMap); the model never invents coordinates.
 *
 * Runs on the same provider and model as the rest of the site (lib/ai/provider.ts).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY = 12_000;

const short = z.string().max(120);
const bodySchema = z.object({
  /** The app's interface language (e.g. "de"); replies and questions come back in it. */
  language: z.string().regex(/^[a-z]{2,3}$/).optional(),
  message: z.string().trim().min(1).max(1_000),
  context: z.object({
    intent: short.nullable(),
    criteria: z.looseObject({
      target: z.looseObject({ point: z.object({ lat: z.number(), lng: z.number() }).optional() }).optional(),
    }),
    asked: z.array(short).max(40),
    showAll: z.boolean(),
    userLocationLabel: z.string().max(200).nullable(),
    resultCount: z.number().nullable(),
    selectedListingId: short.nullable(),
    resultIds: z.array(short).max(12),
  }),
});

// Kept deliberately flat: the API compiles this into a grammar, and a nested
// "array of action objects with many optional fields" was rejected as too large.
const Plan = z.object({
  acknowledgement: z.string().describe("Two or three words that acknowledge the request, like \"Got it.\", in the language of the reply."),
  placeNotFound: z.string().describe("One short sentence saying the place in locationQuery couldn't be found on the map, in the language of the reply. The app only uses it when that happens; empty if there is no locationQuery."),
  reply: z.string().describe("What Zouza says, one to two short friendly sentences. Mention anything you could not do."),
  locationQuery: z.string().nullable().describe("A place the user named (city, area, landmark, address), to be geocoded. null if none."),
  intent: z.enum(["buy", "rent", "stay", "list"]).nullable().describe("Only when the user states or changes it."),
  filters: z
    .object({
      propertyTypes: z.array(z.string()).nullable().describe("apartment, villa, townhouse, studio, loft, house"),
      budgetMin: z.number().nullable(),
      budgetMax: z.number().nullable(),
      bedroomsMin: z.number().nullable(),
      bathroomsMin: z.number().nullable(),
      pool: z.boolean().nullable(),
      garage: z.boolean().nullable(),
      furnished: z.boolean().nullable(),
      seaView: z.boolean().nullable(),
      pets: z.boolean().nullable(),
      guests: z.number().nullable(),
      rentalDuration: z.string().nullable().describe("short, seasonal or long"),
      dateStart: z.string().nullable().describe("ISO date"),
      dateEnd: z.string().nullable().describe("ISO date"),
      nearKind: z.string().nullable().describe("sea, beach, airport, school, supermarket, gym, restaurants, transport, hospital or center"),
      nearKm: z.number().nullable().describe("Straight-line km for nearKind. Convert minutes: walking ≈ 0.08 km/min, driving ≈ 0.6 km/min, and say so in the reply."),
    })
    .nullable()
    .describe("Filters to merge into the search; null when nothing changes."),
  clearFilters: z.boolean().describe("true for 'show me everything', 'start over', 'clear filters'."),
  showAll: z.boolean().describe("true when the user wants no more questions."),
  openUploadPurpose: z.enum(["sell", "rent_out"]).nullable().describe("When the user wants to list their own property."),
  openUploadDuration: z.enum(["short", "seasonal", "long"]).nullable(),
  openListingId: z.string().nullable().describe("One of context.resultIds, or context.selectedListingId, when the user asks to open one."),
  viewMode: z.enum(["map", "list"]).nullable(),
  zoom: z.number().nullable().describe(">1 zooms in, <1 zooms out"),
  showSaved: z.boolean(),
  question: z
    .object({
      key: z.string().describe("Stable id: intent, location, budget, bedrooms, pets, movein, duration, type, purpose, dates, guests"),
      text: z.string(),
      options: z.array(z.object({ label: z.string(), value: z.string() })).nullable(),
    })
    .nullable()
    .describe("At most one follow-up, never one whose key is already in context.asked, never when context.showAll is true."),
});

const SYSTEM = [
  "You are Zouza, the voice assistant of the Zouza app, a friendly Spain-first real-estate app that only connects people with owners (no payments, deposits or legal/tax/financial advice).",
  "You turn what the user says into typed actions on a map-first property search and a short spoken reply.",
  "Rules:",
  "- Extract only what was said. Never invent listings, places, coordinates, prices or availability.",
  "- Put place names in locationQuery; the server geocodes them. Keep existing filters unless the user changes or clears them (filters merge).",
  "- \"show me everything\" / \"just show all\" means clearFilters true, showAll true and no question.",
  "- Selling or renting out their own property means intent list + openUploadPurpose (and openUploadDuration if said).",
  "- Distances are straight-line. Never present them as walking or driving times. \"Near the sea / beach / a school\" with no distance means nearKind with nearKm 2.",
  "- Ask at most one follow-up question, only when it would materially narrow the search, and never a key already in context.asked. Offer 2-4 short options when natural.",
  "- The follow-up question goes only in question.text. The reply itself never asks anything; the app reads the reply and then the question.",
  "- Replies are spoken aloud: warm, concise, no markdown, no lists.",
].join("\n");

async function geocode(query: string, language: string, bias?: { lat: number; lng: number } | null): Promise<object | null> {
  const biasParam = bias ? `&lat=${bias.lat}&lon=${bias.lng}&location_bias_scale=0.4` : "";
  const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&lang=${["en", "de", "fr"].includes(language) ? language : "default"}${biasParam}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5_000) });
  if (!res.ok) return null;
  const data = (await res.json()) as { features?: { geometry: { coordinates: [number, number] }; properties: Record<string, unknown> }[] };
  const f = data.features?.[0];
  if (!f) return null;
  const [lng, lat] = f.geometry.coordinates;
  const p = f.properties;
  const extent = p.extent as [number, number, number, number] | undefined;
  const label = [p.name, p.city !== p.name ? p.city : undefined, p.country].filter(Boolean).join(", ");
  const kind = p.type === "city" || p.type === "locality" ? "city" : p.type === "district" ? "district" : p.osm_key === "place" ? "city" : "place";
  const bounds = extent ? { west: extent[0], north: extent[1], east: extent[2], south: extent[3] } : { north: lat + 0.05, south: lat - 0.05, east: lng + 0.06, west: lng - 0.06 };
  return { label: label || query, point: { lat, lng }, bounds, kind, source: "photon" };
}

export function GET() {
  return json({ ok: isAiEnabled() });
}

export async function POST(request: Request) {
  if (!isAiEnabled()) return json({ error: "Planner isn't configured." }, 503);
  if (tooLarge(request, MAX_BODY)) return json({ error: "Request too large." }, 413);
  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY) return json({ error: "Request too large." }, 413);
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(text);
  } catch {
    return json({ error: "Expected JSON { message, context }." }, 400);
  }
  const body = bodySchema.safeParse(parsedBody);
  if (!body.success) return json({ error: "Invalid request." }, 400);
  if (!(await allowModelCall("plan"))) return json({ error: "Too many requests." }, 429);

  const { message, context: ctx, language } = body.data;
  const context = {
    intent: ctx.intent,
    criteria: { ...ctx.criteria, bounds: undefined },
    asked: ctx.asked,
    showAll: ctx.showAll,
    userLocationLabel: ctx.userLocationLabel,
    resultCount: ctx.resultCount,
    selectedListingId: ctx.selectedListingId,
    resultIds: ctx.resultIds,
    today: new Date().toISOString().slice(0, 10),
  };

  const out = await runStructured({
    system: language && language !== "en" ? `${SYSTEM}\n- The user speaks the language with ISO code "${language}". Write reply, acknowledgement, placeNotFound, question.text and the option labels in that language. Keep question.key and every option value in English, exactly as you would for an English speaker.` : SYSTEM,
    messages: [{ role: "user", content: `Context:\n${JSON.stringify(context)}\n\nUser said: "${message}"` }],
    schema: Plan,
    schemaName: "suza_plan",
    effort: "low",
    maxTokens: 4_000,
  });
  if (!out) return json({ error: "No plan." }, 502);

  const raw: Record<string, unknown>[] = [];
  if (out.intent) raw.push({ type: "setIntent", intent: out.intent });
  if (out.clearFilters) raw.push({ type: "clearFilters" });
  if (out.filters) {
    const { nearKind, nearKm, ...rest } = out.filters;
    const patch: Record<string, unknown> = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== null));
    if (nearKind && nearKm) patch.distance = [{ to: nearKind, maxKm: nearKm }];
    if (Object.keys(patch).length) raw.push({ type: "setFilters", patch });
  }
  if (out.zoom) raw.push({ type: "zoom", factor: out.zoom });
  if (out.viewMode) raw.push({ type: "setViewMode", mode: out.viewMode });
  if (out.openListingId) raw.push({ type: "openListing", id: out.openListingId });
  if (out.openUploadPurpose) raw.push({ type: "openUpload", purpose: out.openUploadPurpose, duration: out.openUploadDuration ?? undefined });
  if (out.showSaved) raw.push({ type: "showSaved" });
  if (out.showAll) raw.push({ type: "showAll" });
  const actions = raw;
  let reply = out.reply;
  // The question is appended by the app; drop any question the model also put in the reply.
  if (out.question) {
    const kept = reply.split(/(?<=[.!?])\s+|(?<=[。！？؟])\s*/).filter((sentence) => !/[?？؟]$/.test(sentence.trim()));
    reply = kept.join(" ").trim() || out.acknowledgement;
  }
  if (out.locationQuery) {
    const target = await geocode(out.locationQuery, language ?? "en", ctx.criteria.target?.point ?? null).catch(() => null);
    if (target) actions.unshift({ type: "setTarget", target });
    else reply = `${reply} ${out.placeNotFound}`.trim();
  }
  const question =
    out.question && !ctx.asked.includes(out.question.key) && !ctx.showAll
      ? { key: out.question.key, text: out.question.text, options: out.question.options ?? undefined }
      : undefined;
  return json({ reply, actions, question });
}
