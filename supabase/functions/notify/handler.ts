// What to email, and to whom, when a row is added. Only imports its own words, so it can be run
// outside Deno.
// The row is read back with the service key from the id alone: a caller can't choose the words
// or the address.

import { fill, layout, WORDS } from "./words.ts";

export type Mail = { to: string; subject: string; text: string; html?: string; replyTo?: string; headers?: Record<string, string> };

// The Supabase client, typed loosely so this file needs no imports.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type Deps = {
  db: Db;
  emailOf: (userId: string) => Promise<string | null>;
  send: (mail: Mail) => Promise<void>;
  siteUrl: string;
  adminEmail: string;
  now?: () => number;
};

export type Outcome = { sent: boolean; why?: string };

const TABLES = ["messages", "viewing_requests", "reports", "contact_submissions"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FRESH_MS = 10 * 60_000;
const HOUR = 60 * 60_000;
// More than this many reports or contact forms in an hour is a flood: stop emailing, not storing.
const ADMIN_PER_HOUR = 20;

const oneLine = (s: unknown, max = 120) => String(s ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const skipped = (why: string): Outcome => ({ sent: false, why });

/** Lets mail apps offer "unsubscribe" instead of "report spam". */
const unsubscribe = (siteUrl: string, adminEmail: string) => ({
  "List-Unsubscribe": `<${siteUrl}/dashboard#emails>, <mailto:${adminEmail}?subject=unsubscribe>`,
});

async function one(db: Db, table: string, columns: string, id: string) {
  const { data, error } = await db.from(table).select(columns).eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

async function blocked(db: Db, a: string, b: string) {
  const { data, error } = await db.rpc("is_blocked_between", { a, b });
  if (error) throw error;
  return data === true;
}

/** The person's language and whether they want alerts. No row, or no table yet: English, alerts on. */
async function preferences(db: Db, userId: string): Promise<{ locale: string; alerts: boolean }> {
  const { data } = await db.from("email_preferences").select("locale, alerts").eq("user_id", userId).maybeSingle();
  return { locale: data && WORDS[data.locale] ? data.locale : "en", alerts: data?.alerts !== false };
}

export async function notify(table: string, id: string, deps: Deps): Promise<Outcome> {
  if (!TABLES.includes(table) || !UUID.test(id)) return skipped("bad_request");
  const { db, siteUrl, adminEmail } = deps;
  const now = deps.now?.() ?? Date.now();
  const columns = {
    messages: "id, conversation_id, sender_id, created_at",
    viewing_requests: "id, listing_id, requester_id, requester_name, kind, preferred_date, end_date, guests, created_at",
    reports: "id, reporter_id, target_type, target_id, reason, details, created_at",
    contact_submissions: "id, reason, name, email, message, created_at",
  }[table]!;
  const row = await one(db, table, columns, id);
  if (!row) return skipped("no_row");
  // Only fresh rows: an old id replayed sends nothing.
  if (now - Date.parse(row.created_at) > FRESH_MS) return skipped("old");

  if (table === "messages") {
    const c = await one(db, "conversations", "id, listing_id, seeker_id, owner_id, seeker_last_read_at, owner_last_read_at", row.conversation_id);
    if (!c) return skipped("no_conversation");
    const toOwner = row.sender_id === c.seeker_id;
    const recipient = toOwner ? c.owner_id : c.seeker_id;
    if (await blocked(db, c.seeker_id, c.owner_id)) return skipped("blocked");
    // One email per burst: nothing if an earlier message from them is still unread and recent.
    const lastRead = Date.parse((toOwner ? c.owner_last_read_at : c.seeker_last_read_at) ?? 0) || 0;
    const since = new Date(Math.max(lastRead, now - HOUR)).toISOString();
    const { count, error } = await db
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("conversation_id", c.id)
      .eq("sender_id", row.sender_id)
      .gt("created_at", since)
      .lt("created_at", row.created_at);
    if (error) throw error;
    if ((count ?? 0) > 0) return skipped("already_told");
    const wants = await preferences(db, recipient);
    if (!wants.alerts) return skipped("alerts_off");
    const to = await deps.emailOf(recipient);
    if (!to) return skipped("no_address");
    const listing = await one(db, "listings", "title", c.listing_id);
    const words = WORDS[wants.locale];
    const title = oneLine(listing?.title) || words.home;
    await deps.send({
      to,
      subject: fill(words.messageSubject, { title }),
      ...layout(words, wants.locale, [fill(words.messageBody, { title })], words.messageButton, `${siteUrl}/dashboard/messages/${c.id}`, `${siteUrl}/dashboard#emails`),
      headers: unsubscribe(siteUrl, adminEmail),
    });
    return { sent: true };
  }

  if (table === "viewing_requests") {
    const listing = await one(db, "listings", "title, owner_id", row.listing_id);
    if (!listing?.owner_id) return skipped("no_listing");
    if (await blocked(db, row.requester_id, listing.owner_id)) return skipped("blocked");
    const { count, error } = await db
      .from("viewing_requests")
      .select("id", { count: "exact", head: true })
      .eq("listing_id", row.listing_id)
      .eq("requester_id", row.requester_id)
      .gt("created_at", new Date(now - HOUR).toISOString())
      .lt("created_at", row.created_at);
    if (error) throw error;
    if ((count ?? 0) >= 2) return skipped("too_many");
    const wants = await preferences(db, listing.owner_id);
    if (!wants.alerts) return skipped("alerts_off");
    const to = await deps.emailOf(listing.owner_id);
    if (!to) return skipped("no_address");
    const words = WORDS[wants.locale];
    const title = oneLine(listing.title) || words.home;
    const kind = row.kind === "stay" || row.kind === "move_in" ? row.kind : "viewing";
    const when = row.end_date ? `${row.preferred_date} – ${row.end_date}` : row.preferred_date;
    const lines = [
      fill(words.requestBody[kind as "viewing"], { title, name: oneLine(row.requester_name) || words.someone }),
      fill(words.date, { date: when ?? words.noDate }),
      ...(row.guests ? [fill(words.guests, { guests: String(row.guests) })] : []),
    ];
    await deps.send({
      to,
      subject: fill(words.requestSubject[kind as "viewing"], { title }),
      ...layout(words, wants.locale, lines, words.requestButton, `${siteUrl}/dashboard`, `${siteUrl}/dashboard#emails`),
      headers: unsubscribe(siteUrl, adminEmail),
    });
    return { sent: true };
  }

  const { count, error } = await db
    .from(table)
    .select("id", { count: "exact", head: true })
    .gt("created_at", new Date(now - HOUR).toISOString())
    .lt("created_at", row.created_at);
  if (error) throw error;
  if ((count ?? 0) >= ADMIN_PER_HOUR) return skipped("flood");

  if (table === "reports") {
    await deps.send({
      to: adminEmail,
      subject: `Zouza report: ${oneLine(row.reason)} (${oneLine(row.target_type)})`,
      text: `A report was filed. Act on it within 24 hours.\n\nReason: ${row.reason}\nAbout: ${row.target_type} ${row.target_id}\nFiled by: ${row.reporter_id ?? "unknown"}\nReport: ${row.id}\n\n${String(row.details ?? "").slice(0, 2000)}\n`,
    });
    return { sent: true };
  }

  const reply = oneLine(row.email, 200);
  await deps.send({
    to: adminEmail,
    replyTo: /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(reply) ? reply : undefined,
    subject: `Zouza contact form: ${oneLine(row.reason)}`,
    text: `From: ${oneLine(row.name)} <${reply}>\nReason: ${oneLine(row.reason)}\n\n${String(row.message ?? "").slice(0, 5000)}\n`,
  });
  return { sent: true };
}
