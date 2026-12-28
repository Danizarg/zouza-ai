import { cancelSubscriptionsFor } from "@/lib/billing/server";
import { userIdFor } from "@/lib/photos/auth";
import { deletePhoto, keyFromUrl, listPhotos, r2Configured } from "@/lib/r2";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { json, tooLarge } from "@/lib/suza/http";
import { deleteDocumentsOf } from "@/lib/verification/retention";

/**
 * POST /api/photos/delete — removes the caller's own photos from R2.
 *   JSON { urls: string[] }  the stored addresses of photos to remove, or
 *   JSON { all: true }       everything the caller has stored. This is the step the app and
 *                            the website take before deleting an account, so it also stops
 *                            any paid plan first: nobody may be charged for a deleted account.
 *                            Their private verification documents go too.
 * Only keys under the caller's own id are ever touched. Answers { deleted }.
 * Auth is the same as /api/photos/upload.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (tooLarge(request, 64_000)) return json({ error: "Request too large." }, 413);
  const userId = await userIdFor(request);
  if (!userId) return json({ error: "Sign in first." }, 401);
  const body = (await request.json().catch(() => null)) as { urls?: unknown; all?: unknown } | null;
  if (body?.all === true) {
    try {
      await cancelSubscriptionsFor(userId);
    } catch (e) {
      console.error("[photos/delete] couldn't cancel the subscription", e);
      return json({ error: "billing_unavailable" }, 502);
    }
    try {
      const db = getSupabaseAdmin();
      if (db) await deleteDocumentsOf(db, userId);
    } catch (e) {
      console.error("[photos/delete] couldn't delete the verification documents", e);
      return json({ error: "storage_unavailable" }, 502);
    }
  }
  if (!r2Configured()) return json({ deleted: 0, skipped: true });

  try {
    let keys: string[];
    if (body?.all === true) {
      keys = await listPhotos(`${userId}/`);
    } else if (Array.isArray(body?.urls)) {
      keys = body.urls
        .slice(0, 200)
        .map((u) => (typeof u === "string" ? keyFromUrl(u) : null))
        .filter((k): k is string => k !== null && k.startsWith(`${userId}/`));
    } else {
      return json({ error: "Send `urls` or `all`." }, 400);
    }
    for (let i = 0; i < keys.length; i += 10) await Promise.all(keys.slice(i, i + 10).map(deletePhoto));
    return json({ deleted: keys.length });
  } catch (e) {
    console.warn("[photos/delete] failed", e);
    return json({ error: "storage_unavailable" }, 502);
  }
}
