import "server-only";

import { getSupabaseServerClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";

/**
 * The signed-in person behind a request, or null. The mobile app sends its
 * session token as `Authorization: Bearer ...`; the website sends its cookies.
 */
export async function userIdFor(request: Request): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;

  const bearer = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (bearer) {
    const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await client.auth.getUser(bearer);
    return data.user?.id ?? null;
  }
  const server = await getSupabaseServerClient();
  const { data } = (await server?.auth.getUser()) ?? { data: { user: null } };
  return data.user?.id ?? null;
}
