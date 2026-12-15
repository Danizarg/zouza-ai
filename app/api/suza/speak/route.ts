import { allowModelCall } from "@/lib/ai/rate-limit";
import { json, tooLarge } from "@/lib/suza/http";
import { realtimeSpeak } from "@/lib/suza/realtime-tts";
import { decodeWav, encodeWav, shape, SHAPE_VERSION, TTS_INSTRUCTIONS, TTS_VOICE } from "@/lib/suza/voice";
import { createHash } from "node:crypto";

/**
 * /api/suza/speak — Suza's voice for the Zouza app.
 *
 * GET            → { ok, version }. `version` changes whenever she would sound
 *                  different, so the phone knows its saved clips are stale.
 * POST { text }  → the shaped line as a stereo 16-bit WAV (x-duration-ms header).
 *
 * One request, no stored files: serverless instances share nothing.
 *
 * Server env: SUZA_TTS_API_KEY or OPENAI_API_KEY. Optional SUZA_TTS_ENGINE
 * ("speech" | "realtime"), SUZA_TTS_MODEL, SUZA_TTS_REALTIME_MODEL, SUZA_TTS_URL,
 * SUZA_TTS_REALTIME_URL, SUZA_TTS_VOICE, SUZA_TTS_INSTRUCTIONS.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TTS_URL = process.env.SUZA_TTS_URL || "https://api.openai.com/v1/audio/speech";
const SPEECH_MODEL = process.env.SUZA_TTS_MODEL || "gpt-4o-mini-tts";
const REALTIME_MODEL = process.env.SUZA_TTS_REALTIME_MODEL || "gpt-realtime-2.1-mini";
// A day before OpenAI's 2027-01-06 shutdown of the speech models.
const SPEECH_ENDS = Date.parse("2027-01-05T00:00:00Z");
const MAX_CHARS = 600;
const CACHE_MAX = 30;

type Engine = "speech" | "realtime";
type Clip = { wav: Uint8Array; durationMs: number };

const key = () => process.env.SUZA_TTS_API_KEY || process.env.OPENAI_API_KEY || "";

/** The engines to try, in order. */
function engines(): Engine[] {
  const forced = process.env.SUZA_TTS_ENGINE;
  const speechAlive = Date.now() < SPEECH_ENDS;
  const first: Engine = forced === "speech" || forced === "realtime" ? forced : speechAlive ? "speech" : "realtime";
  if (first === "realtime") return speechAlive ? ["realtime", "speech"] : ["realtime"];
  return ["speech", "realtime"];
}

function version(): string {
  const [engine] = engines();
  const model = engine === "speech" ? SPEECH_MODEL : REALTIME_MODEL;
  return createHash("sha1")
    .update(`${SHAPE_VERSION}|${engine}|${model}|${TTS_VOICE}|${TTS_INSTRUCTIONS}`)
    .digest("hex")
    .slice(0, 8);
}

// Lines Suza says often are made once per server instance and cost nothing after that.
const cache = new Map<string, Clip>();
const pending = new Map<string, Promise<Clip>>();

async function speechEndpoint(text: string) {
  const res = await fetch(TTS_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
    body: JSON.stringify({ model: SPEECH_MODEL, voice: TTS_VOICE, input: text, instructions: TTS_INSTRUCTIONS, response_format: "wav" }),
    signal: AbortSignal.timeout(18_000),
  });
  if (!res.ok) throw new Error(`tts ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
  return decodeWav(new Uint8Array(await res.arrayBuffer()));
}

async function synthesise(text: string): Promise<Clip> {
  let failure: unknown;
  for (const engine of engines()) {
    try {
      const { samples, sampleRate } =
        engine === "speech"
          ? await speechEndpoint(text)
          : await realtimeSpeak({ apiKey: key(), model: REALTIME_MODEL, voice: TTS_VOICE, instructions: TTS_INSTRUCTIONS, text });
      const { left, right } = shape(samples, sampleRate);
      return { wav: encodeWav(left, right, sampleRate), durationMs: Math.round((left.length / sampleRate) * 1000) };
    } catch (e) {
      console.warn(`[suza/speak] ${engine} engine failed`, e);
      failure = e;
    }
  }
  throw failure;
}

function audio(clip: Clip): Response {
  return new Response(new Blob([clip.wav as BlobPart]).stream(), {
    headers: { "content-type": "audio/wav", "cache-control": "no-store", "x-duration-ms": String(clip.durationMs) },
  });
}

export function GET() {
  return json({ ok: key().length > 0, version: version() });
}

export async function POST(request: Request) {
  if (!key()) return json({ error: "Voice isn't configured." }, 503);
  if (tooLarge(request, 8_000)) return json({ error: "Line too long." }, 413);
  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  if (!body || typeof body.text !== "string") return json({ error: "Expected JSON { text }." }, 400);
  const text = body.text.replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
  if (!text) return json({ error: "Nothing to say." }, 400);

  const id = `${version()}|${text}`;
  const cached = cache.get(id);
  if (cached) return audio(cached);

  let job = pending.get(id);
  if (!job) {
    if (!(await allowModelCall("speak"))) return json({ error: "Too many requests." }, 429);
    job = synthesise(text);
    pending.set(id, job);
    const forget = () => void pending.delete(id);
    job.then(forget, forget);
  }
  try {
    const clip = await job;
    cache.set(id, clip);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
    return audio(clip);
  } catch {
    return json({ error: "Voice synthesis failed." }, 502);
  }
}
