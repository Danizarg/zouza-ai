// delete-account: a signed-in person erases their own account (App Store rule 5.1.1(v)).
// Deno Edge Function. The secret key is Supabase's built-in SUPABASE_SERVICE_ROLE_KEY and never
// leaves the server. Whose account goes is decided by the caller's token alone, never by the body.
//
// Order matters: photos first (Supabase refuses to delete a user who still owns storage files),
// then the auth user, which cascades through profiles to listings, saves, conversations,
// viewing requests, reviews and blocks. Any failure leaves the account in place so it can be retried.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const BUCKET = "listing-images";
const PAGE = 1000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

/** Every file under a folder; `list` returns one level, and sub-folders come back with a null id. */
async function filesUnder(admin: SupabaseClient, folder: string): Promise<string[]> {
  const files: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(BUCKET).list(folder, { limit: PAGE, offset });
    if (error) throw error;
    for (const entry of data ?? []) {
      const path = `${folder}/${entry.name}`;
      if (entry.id === null) files.push(...(await filesUnder(admin, path)));
      else files.push(path);
    }
    if (!data || data.length < PAGE) return files;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return reply(401, { error: "not_signed_in" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return reply(401, { error: "not_signed_in" });
  const userId = data.user.id;

  try {
    const files = await filesUnder(admin, userId);
    for (let i = 0; i < files.length; i += PAGE) {
      const { error } = await admin.storage.from(BUCKET).remove(files.slice(i, i + PAGE));
      if (error) throw error;
    }

    // Reports they filed go; reports about them stay (reporter and subject are kept for safety).
    const { error: reportsError } = await admin.from("reports").delete().eq("reporter_id", userId);
    if (reportsError) throw reportsError;

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw deleteError;
  } catch (e) {
    console.error("delete-account failed", userId, e);
    return reply(500, { error: "delete_failed" });
  }

  return reply(200, { ok: true });
});
