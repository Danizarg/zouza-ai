import { allowModelCall } from "@/lib/ai/rate-limit";
import { userIdFor } from "@/lib/photos/auth";
import { moderateImage } from "@/lib/photos/screen";
import { checkBucket, photoUrl, putPhoto, r2Configured } from "@/lib/r2";
import { json, tooLarge } from "@/lib/suza/http";
import { randomBytes } from "node:crypto";

/**
 * POST /api/photos/upload — stores one listing photo in R2 for a signed-in
 * person, after the same content check as /api/photos/screen.
 *
 *   multipart/form-data: `photo` (JPEG, PNG or WebP, up to 3 MB; the app and the
 *   website shrink to about 0.3 MB first), `listing` (any id the caller chose for
 *   the home), `index` (position, 0-99).
 *   Auth: the session cookie, or `Authorization: Bearer <access token>` from the app.
 *
 * Answers { url, key }. 401 signed out, 422 { error: "not_allowed" } when the photo is
 * refused. 5xx means storage is unavailable: callers fall back to Supabase Storage.
 *
 * GET answers { configured }; with ?deep=1 it also proves the keys can list the bucket, and if not, says why.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BYTES = 3 * 1024 * 1024;

/** The real type from the first bytes, whatever the caller says. Anything else is refused. */
function sniff(bytes: Uint8Array): { type: string; ext: string } | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { type: "image/png", ext: "png" };
  const riff = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF";
  if (riff && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return { type: "image/webp", ext: "webp" };
  return null;
}

export async function GET(request: Request) {
  const configured = r2Configured();
  if (!configured || new URL(request.url).searchParams.get("deep") !== "1") return json({ configured });
  const result = await checkBucket();
  // Shape only, never the value: enough to spot a pasted URL or a stray character.
  const accountId = (process.env.R2_ACCOUNT_ID ?? "").trim();
  return json({
    configured,
    reachable: result.ok,
    status: result.status,
    code: result.code,
    error: result.error,
    cause: result.cause,
    accountIdLength: accountId.length,
    accountIdLooksRight: /^[0-9a-f]{32}$/i.test(accountId),
  });
}

export async function POST(request: Request) {
  if (!r2Configured()) return json({ error: "storage_unavailable" }, 503);
  if (tooLarge(request, MAX_BYTES + 16_000)) return json({ error: "Photo too large." }, 413);

  const userId = await userIdFor(request);
  if (!userId) return json({ error: "Sign in to upload photos." }, 401);

  const form = await request.formData().catch(() => null);
  const photo = form?.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return json({ error: "Missing `photo` file." }, 400);
  if (photo.size > MAX_BYTES) return json({ error: "Photo too large." }, 413);

  const listing = String(form?.get("listing") ?? "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(listing)) return json({ error: "Bad `listing`." }, 400);
  const index = Number.parseInt(String(form?.get("index") ?? "0"), 10);
  if (!Number.isInteger(index) || index < 0 || index > 99) return json({ error: "Bad `index`." }, 400);

  const bytes = new Uint8Array(await photo.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return json({ error: "Only JPEG, PNG or WebP photos." }, 415);

  if (!(await allowModelCall("photo"))) return json({ error: "Too many requests." }, 429);
  const verdict = await moderateImage(`data:${kind.type};base64,${Buffer.from(bytes).toString("base64")}`);
  if (!verdict.allowed) return json({ error: "not_allowed", categories: verdict.categories }, 422);

  const key = `${userId}/${listing}/${String(index).padStart(2, "0")}-${randomBytes(4).toString("hex")}.${kind.ext}`;
  try {
    await putPhoto(key, bytes, kind.type);
  } catch (e) {
    console.warn("[photos/upload] R2 write failed", e);
    return json({ error: "storage_unavailable" }, 502);
  }
  return json({ url: photoUrl(key), key });
}
