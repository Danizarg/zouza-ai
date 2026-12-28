import { createHmac } from "node:crypto";

/**
 * The shared store of Zouza's spoken lines. Plain functions with no server-only guard, so
 * scripts/check-voice-cache.mjs can run them. The route that uses them is app/api/suza/speak.
 *
 * A line is synthesised once, kept in the R2 bucket, and every later request for the same
 * line in the same voice reads it back instead of paying for the voice model again.
 */

/** Any real clip is far larger than this; an error body posing as a clip is not. */
export const MIN_CLIP_BYTES = 4096;

/**
 * Where a line lives: voice/<voice version>/<hash>.wav. The hash is keyed with a server secret,
 * so knowing a line and the (public) voice version still doesn't give the address. A new voice
 * version means new addresses, and the old clips are simply never read again.
 */
export function clipKey(secret: string, version: string, text: string): string {
  const digest = createHmac("sha256", secret).update(`${version}|${text}`).digest("hex");
  return `voice/${version}/${digest}.wav`;
}

/** Whether these bytes are a whole WAV clip, so a half-written or error object is never played. */
export function isClip(bytes: Uint8Array): boolean {
  if (bytes.length < MIN_CLIP_BYTES) return false;
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  return tag(0) === "RIFF" && tag(8) === "WAVE";
}

/** Length of a 16-bit PCM clip as written by lib/suza/voice.ts encodeWav (44-byte header). */
export function clipDurationMs(wav: Uint8Array): number {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const channels = view.getUint16(22, true) || 1;
  const sampleRate = view.getUint32(24, true) || 24_000;
  const frames = Math.floor((wav.length - 44) / (2 * channels));
  return Math.round((frames / sampleRate) * 1000);
}

/**
 * Lines worth keeping. A reply can repeat something a person said, so a line that holds an
 * email address or a long run of digits (a phone number) is spoken but never stored.
 */
export function worthKeeping(text: string): boolean {
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(text)) return false;
  if (/\d[\s().-]*\d[\s().-]*\d[\s().-]*\d[\s().-]*\d[\s().-]*\d[\s().-]*\d/.test(text)) return false;
  return true;
}
