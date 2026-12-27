// Checks lib/suza/clip-cache.ts: the address of a spoken line, what counts as a whole clip,
// its length, and which lines are never stored.
// Run: node --experimental-strip-types scripts/check-voice-cache.mjs
import { clipDurationMs, clipKey, isClip, MIN_CLIP_BYTES, worthKeeping } from "../lib/suza/clip-cache.ts";
import { encodeWav } from "../lib/suza/voice.ts";

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };

const a = clipKey("secret-one", "ab12cd34", "Here are the homes I found.");
check("the same line and voice give the same address", a === clipKey("secret-one", "ab12cd34", "Here are the homes I found."));
check("the address is voice/<version>/<64 hex>.wav", /^voice\/ab12cd34\/[0-9a-f]{64}\.wav$/.test(a));
check("another line gets another address", a !== clipKey("secret-one", "ab12cd34", "Here are the homes I found!"));
check("a new voice version gets new addresses", a !== clipKey("secret-one", "ffffffff", "Here are the homes I found."));
check("a different secret gives a different address, so the line alone doesn't reveal it", a.split("/")[2] !== clipKey("secret-two", "ab12cd34", "Here are the homes I found.").split("/")[2]);
check("the line itself never appears in the address", !a.toLowerCase().includes("homes"));

const sr = 24_000;
const seconds = 2;
const tone = new Float32Array(sr * seconds).map((_, i) => Math.sin(i / 20) * 0.3);
const wav = encodeWav(tone, tone, sr);
check("a clip written by the voice code counts as a clip", isClip(wav));
check("its length is read back from the file", Math.abs(clipDurationMs(wav) - seconds * 1000) <= 1);
check("an error body is not a clip", !isClip(new TextEncoder().encode(JSON.stringify({ error: "Too many requests." }))));
check("a clip cut off to nothing is not a clip", !isClip(wav.slice(0, MIN_CLIP_BYTES - 1)));
check("a big file that isn't a WAV is not a clip", !isClip(new Uint8Array(MIN_CLIP_BYTES * 2).fill(7)));

check("a normal line is kept", worthKeeping("I found twelve homes near Marbella with a pool."));
check("a line with an email address is not kept", !worthKeeping("I will write to maria.lopez@example.com for you."));
check("a line with a phone number is not kept", !worthKeeping("Call her on +34 612 345 678 to arrange it."));
check("a line with a few digits is kept", worthKeeping("I found 3 homes under 500,000 euros with 2 bedrooms."));

process.exit(failed ? 1 : 0);
