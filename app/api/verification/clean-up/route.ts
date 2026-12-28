import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { json } from "@/lib/suza/http";
import { deleteOldDocuments } from "@/lib/verification/retention";

/**
 * GET /api/verification/clean-up deletes verification documents that have been kept long enough
 * (lib/verification/retention.ts). Vercel calls it once a night, see vercel.json.
 *
 * It takes no input and only ever deletes what is already overdue, so it works without a secret:
 * a stranger calling it changes nothing that night's run wouldn't. With CRON_SECRET set in Vercel,
 * only Vercel's own calls are answered.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PAUSE = 10 * 60_000;
let lastRun = 0;

export async function GET(request: Request) {
  const secret = (process.env.CRON_SECRET ?? "").trim();
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Not allowed." }, 401);
  const db = getSupabaseAdmin();
  if (!db) return json({ error: "not_configured" }, 503);
  if (!secret && Date.now() - lastRun < PAUSE) return json({ ok: true, skipped: true });
  lastRun = Date.now();
  try {
    const { expired, orphaned } = await deleteOldDocuments(db);
    console.info(`[verification] deleted ${expired} old documents and ${orphaned} loose files`);
    return json({ ok: true });
  } catch (e) {
    lastRun = 0;
    console.error("[verification] clean-up failed", e);
    return json({ error: "clean_up_failed" }, 500);
  }
}
