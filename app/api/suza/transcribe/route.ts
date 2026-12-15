import { allowModelCall } from "@/lib/ai/rate-limit";
import { json, tooLarge } from "@/lib/suza/http";

/**
 * POST /api/suza/transcribe — speech-to-text for the Zouza app: multipart
 * `audio` (+ `language`) in, { text } out. The clip is forwarded and dropped.
 * GET returns { ok } so the app only offers the microphone when this works.
 *
 * Server env: SUZA_STT_API_KEY or OPENAI_API_KEY. Optional SUZA_STT_URL, SUZA_STT_MODEL.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STT_URL = process.env.SUZA_STT_URL || "https://api.openai.com/v1/audio/transcriptions";
// gpt-transcribe replaces the gpt-4o transcription models, which end 2027-02-26.
const STT_MODEL = process.env.SUZA_STT_MODEL || "gpt-transcribe";
const STT_FALLBACK = "gpt-4o-mini-transcribe";
// A turn is at most 15 s, about 240 KB as the app records it.
const MAX_BYTES = 1.5 * 1024 * 1024;

const key = () => process.env.SUZA_STT_API_KEY || process.env.OPENAI_API_KEY || "";

export function GET() {
  return json({ ok: key().length > 0 });
}

function forward(audio: File, model: string, language: string | null) {
  const form = new FormData();
  form.append("file", audio, audio.name || "speech.m4a");
  form.append("model", model);
  // gpt-transcribe takes a list of languages; the older models take one.
  if (language) form.append(model.startsWith("gpt-transcribe") ? "languages[]" : "language", language);
  // Real-estate vocabulary the recogniser would otherwise mangle.
  form.append("prompt", "Zouza, Suza, Marbella, Puerto Banús, Málaga, Estepona, Sevilla, Valencia, apartment, villa, townhouse, bedrooms, pool, sea view.");
  return fetch(STT_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key()}` },
    body: form,
    signal: AbortSignal.timeout(22_000),
  });
}

export async function POST(request: Request) {
  if (!key()) return json({ error: "Transcription isn't configured." }, 503);
  if (tooLarge(request, MAX_BYTES + 4_000)) return json({ error: "Clip too long." }, 413);
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof File) || audio.size === 0) return json({ error: "Missing `audio` file." }, 400);
  if (audio.size > MAX_BYTES) return json({ error: "Clip too long." }, 413);
  const raw = form!.get("language");
  const language = typeof raw === "string" && /^[a-z]{2}$/i.test(raw) ? raw.toLowerCase() : null;
  if (!(await allowModelCall("transcribe"))) return json({ error: "Too many requests." }, 429);

  try {
    let res = await forward(audio, STT_MODEL, language);
    // A model the account can't use (or one since retired) answers 400, 403 or 404.
    if ([400, 403, 404].includes(res.status) && STT_MODEL !== STT_FALLBACK) {
      console.warn("[suza/transcribe]", STT_MODEL, res.status, (await res.text().catch(() => "")).slice(0, 300));
      res = await forward(audio, STT_FALLBACK, language);
    }
    if (!res.ok) {
      console.warn("[suza/transcribe] upstream", res.status, (await res.text().catch(() => "")).slice(0, 300));
      return json({ error: "Transcription service error." }, 502);
    }
    const data = (await res.json()) as { text?: string };
    return json({ text: (data.text ?? "").trim() });
  } catch (e) {
    console.warn("[suza/transcribe] failed", e);
    return json({ error: "Transcription timed out." }, 504);
  }
}
