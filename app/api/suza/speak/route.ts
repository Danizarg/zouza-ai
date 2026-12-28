import { allowModelCall } from "@/lib/ai/rate-limit";
import { getClip, putClip, r2Configured, voiceClipKey } from "@/lib/r2";
import { clipDurationMs, isClip, worthKeeping } from "@/lib/suza/clip-cache";
import { json, tooLarge } from "@/lib/suza/http";
import { realtimeSpeak } from "@/lib/suza/realtime-tts";
import { decodeWav, encodeWav, instructionsFor, shape, SHAPE_VERSION, TTS_VOICE } from "@/lib/suza/voice";
import { createHash } from "node:crypto";
import { after } from "next/server";

/**
 * /api/suza/speak — Suza's voice for the Zouza app.
 *
 * GET            → { ok, version }. `version` changes whenever she would sound
 *                  different, so the phone knows its saved clips are stale.
 * POST { text, language? }  → the shaped line as a stereo 16-bit WAV (x-duration-ms header).
 *
 * A line is paid for once. This instance remembers the last few lines; every other instance
 * and every later day reads the line from the R2 bucket (voice/<version>/<hash>.wav, see
 * lib/suza/clip-cache.ts) before it asks a voice model. A new `version` means new keys.
 * Without R2 configured it behaves as before: synthesise on every miss.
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

/** Names the voice a clip was made with. English gives the same value as before languages existed. */
function version(language = "en"): string {
  const [engine] = engines();
  const model = engine === "speech" ? SPEECH_MODEL : REALTIME_MODEL;
  return createHash("sha1")
    .update(`${SHAPE_VERSION}|${engine}|${model}|${TTS_VOICE}|${instructionsFor(language)}`)
    .digest("hex")
    .slice(0, 8);
}

// The last few lines this instance served: answered without even a trip to R2.
const cache = new Map<string, Clip>();
type Made = { clip: Clip; persist: boolean };
const pending = new Map<string, Promise<Made>>();

class RateLimited extends Error {}

/** A line already in the shared store, or null (also on any R2 trouble: the voice model is the fallback). */
async function readStored(version: string, text: string): Promise<Clip | null> {
  if (!r2Configured()) return null;
  try {
    const wav = await getClip(voiceClipKey(version, text));
    if (!wav || !isClip(wav)) return null;
    return { wav, durationMs: clipDurationMs(wav) };
  } catch (e) {
    console.warn("[suza/speak] shared store read failed", e);
    return null;
  }
}

async function saveStored(version: string, text: string, clip: Clip): Promise<void> {
  try {
    await putClip(voiceClipKey(version, text), clip.wav);
  } catch (e) {
    console.warn("[suza/speak] shared store write failed", e);
  }
}

async function speechEndpoint(text: string, instructions: string) {
  const res = await fetch(TTS_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
    body: JSON.stringify({ model: SPEECH_MODEL, voice: TTS_VOICE, input: text, instructions, response_format: "wav" }),
    signal: AbortSignal.timeout(18_000),
  });
  if (!res.ok) throw new Error(`tts ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
  return decodeWav(new Uint8Array(await res.arrayBuffer()));
}

async function synthesise(text: string, language: string): Promise<{ clip: Clip; engine: Engine }> {
  const instructions = instructionsFor(language);
  let failure: unknown;
  for (const engine of engines()) {
    try {
      const { samples, sampleRate } =
        engine === "speech"
          ? await speechEndpoint(text, instructions)
          : await realtimeSpeak({ apiKey: key(), model: REALTIME_MODEL, voice: TTS_VOICE, instructions, text });
      const { left, right } = shape(samples, sampleRate);
      return {
        clip: { wav: encodeWav(left, right, sampleRate), durationMs: Math.round((left.length / sampleRate) * 1000) },
        engine,
      };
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
  const body = (await request.json().catch(() => null)) as { text?: unknown; language?: unknown } | null;
  if (!body || typeof body.text !== "string") return json({ error: "Expected JSON { text }." }, 400);
  const text = body.text.replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
  if (!text) return json({ error: "Nothing to say." }, 400);

  const language = typeof body.language === "string" && /^[a-z]{2,3}$/.test(body.language) ? body.language : "en";
  const v = version(language);
  const id = `${v}|${text}`;
  const cached = cache.get(id);
  if (cached) return audio(cached);

  let job = pending.get(id);
  const started = !job;
  if (!job) {
    job = (async (): Promise<Made> => {
      const stored = await readStored(v, text);
      if (stored) return { clip: stored, persist: false };
      if (!(await allowModelCall("speak"))) throw new RateLimited();
      const { clip, engine } = await synthesise(text, language);
      // The version names the first engine, so a line the fallback engine made would sit under the wrong voice.
      return { clip, persist: engine === engines()[0] };
    })();
    pending.set(id, job);
    const forget = () => void pending.delete(id);
    job.then(forget, forget);
  }
  try {
    const made = await job;
    cache.set(id, made.clip);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
    // Written after the answer has gone out, so the first listener never waits for the store.
    if (started && made.persist && r2Configured() && worthKeeping(text)) after(() => saveStored(v, text, made.clip));
    return audio(made.clip);
  } catch (e) {
    if (e instanceof RateLimited) return json({ error: "Too many requests." }, 429);
    return json({ error: "Voice synthesis failed." }, 502);
  }
}
