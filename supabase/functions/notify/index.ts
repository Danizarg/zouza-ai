// notify: email alerts for new messages, viewing requests, reports and contact forms.
// Called by the database (migration 0011) with a shared secret, not by people, so it is
// deployed with --no-verify-jwt.
//
// Secrets: NOTIFY_SECRET, SMTP_HOST, SMTP_USER, SMTP_PASS. Optional: SMTP_PORT (465; Supabase
// blocks 25 and 587), SMTP_FROM, ADMIN_EMAIL, SITE_URL. Without them nothing is sent.
import { createClient } from "jsr:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";
import { notify } from "./handler.ts";

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });
  const secret = Deno.env.get("NOTIFY_SECRET");
  if (!secret || req.headers.get("x-notify-secret") !== secret) return reply(401, { error: "not_allowed" });

  const host = Deno.env.get("SMTP_HOST");
  const user = Deno.env.get("SMTP_USER");
  const pass = Deno.env.get("SMTP_PASS");
  if (!host || !user || !pass) return reply(200, { sent: false, why: "mail_not_configured" });

  const body = (await req.json().catch(() => null)) as { table?: string; id?: string } | null;
  if (!body?.table || !body.id) return reply(400, { error: "bad_request" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const port = Number(Deno.env.get("SMTP_PORT") || 465);
  const mailer = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  // Always our own domain, so SPF, DKIM and DMARC line up even if the mailbox login is something else.
  const from = Deno.env.get("SMTP_FROM") || "Zouza <info@zouza.ai>";

  try {
    const outcome = await notify(body.table, body.id, {
      db,
      emailOf: async (id) => (await db.auth.admin.getUserById(id)).data.user?.email ?? null,
      send: async (mail) => {
        await mailer.sendMail({ from, ...mail });
      },
      siteUrl: (Deno.env.get("SITE_URL") || "https://www.zouza.ai").replace(/\/$/, ""),
      adminEmail: Deno.env.get("ADMIN_EMAIL") || "info@zouza.ai",
    });
    return reply(200, outcome);
  } catch (e) {
    console.error("notify failed", body.table, body.id, e);
    return reply(500, { error: "notify_failed" });
  }
});
