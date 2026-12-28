import "server-only";

import { createR2Client } from "@/lib/r2-client";
import { clipKey } from "@/lib/suza/clip-cache";

/**
 * Cloudflare R2, where listing photos and Zouza's spoken lines live. SERVER ONLY: the keys are Vercel
 * environment variables and never reach a browser or the mobile app.
 *
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
 *
 * Photos are read through www.zouza.ai/photos/..., which next.config.ts rewrites
 * to the bucket's public address (R2_PUBLIC_URL, or the default there).
 */
// Trimmed: a pasted value often carries a trailing space or line break.
const config = () => ({
  accountId: (process.env.R2_ACCOUNT_ID ?? "").trim(),
  accessKeyId: (process.env.R2_ACCESS_KEY_ID ?? "").trim(),
  secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY ?? "").trim(),
  bucket: (process.env.R2_BUCKET ?? "").trim(),
  endpoint: process.env.R2_ENDPOINT || undefined, // tests only
});

export const r2Configured = () => {
  const { accountId, accessKeyId, secretAccessKey, bucket } = config();
  return [accountId, accessKeyId, secretAccessKey, bucket].every((v) => v.length > 0);
};

const client = () => createR2Client(config());
export const putPhoto = (key: string, body: Uint8Array, contentType: string) => client().putPhoto(key, body, contentType);
export const deletePhoto = (key: string) => client().deletePhoto(key);
export const listPhotos = (prefix: string) => client().listPhotos(prefix);
export const checkBucket = () => client().check();

/** Zouza's spoken lines (app/api/suza/speak), kept under voice/. Not photos, though they share the bucket. */
export const getClip = (key: string) => client().getObject(key);
export const putClip = (key: string, body: Uint8Array) => client().putClip(key, body);
export const voiceClipKey = (version: string, text: string) => clipKey(config().secretAccessKey, version, text);

/** Where a photo is shown from. Stored in the database, so it never changes with the storage behind it. */
export const PHOTO_ORIGIN = (process.env.ZOUZA_PHOTO_ORIGIN || "https://www.zouza.ai").replace(/\/$/, "");
export const photoUrl = (key: string) => `${PHOTO_ORIGIN}/photos/${key}`;

/** "<user>/<listing>/00-ab12cd34.jpg" from a stored photo address, or null for anything that isn't ours. */
export function keyFromUrl(url: string): string | null {
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return null;
  }
  if (!path.startsWith("/photos/")) return null;
  const key = decodeURIComponent(path.slice("/photos/".length));
  return key && !key.split("/").some((part) => part === ".." || part === "." || part === "") ? key : null;
}
