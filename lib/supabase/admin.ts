import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** The database and storage with the server's own key, which row level security doesn't apply to. Null without it. */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}
