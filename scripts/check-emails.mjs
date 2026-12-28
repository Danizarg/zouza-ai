// Checks Zouza's emails without sending any. Run: node --experimental-strip-types scripts/check-emails.mjs
import assert from "node:assert/strict";
import { notify } from "../supabase/functions/notify/handler.ts";
import { WORDS } from "../supabase/functions/notify/words.ts";
import { AUTH_EMAILS } from "./supabase/auth-emails.mjs";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n     ", e.message); } };
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const now = new Date().toISOString();

/** Just enough of the Supabase client for the handler. */
function setup({ prefs = null, title = "Flat <b>by</b> the sea\r\nBcc: x@y.z" } = {}) {
  const rows = {
    messages: { id: id(1), conversation_id: id(2), sender_id: id(3), created_at: now },
    conversations: { id: id(2), listing_id: id(4), seeker_id: id(3), owner_id: id(5) },
    viewing_requests: { id: id(6), listing_id: id(4), requester_id: id(3), requester_name: "Ana", kind: "viewing", preferred_date: "2027-01-10", created_at: now },
    listings: { title, owner_id: id(5) },
    email_preferences: prefs,
  };
  const sent = [];
  const from = (table) => {
    const q = { count: 0, error: null, maybeSingle: async () => ({ data: rows[table] ?? null, error: null }) };
    for (const m of ["select", "eq", "gt", "lt"]) q[m] = () => q;
    return q;
  };
  return { sent, deps: { db: { from, rpc: async () => ({ data: false, error: null }) }, emailOf: async () => "owner@example.com", send: async (m) => void sent.push(m), siteUrl: "https://www.zouza.ai", adminEmail: "info@zouza.ai" } };
}

await check("message alert: own-domain links, unsubscribe header, no injected headers or HTML", async () => {
  const { sent, deps } = setup();
  assert.deepEqual(await notify("messages", id(1), deps), { sent: true });
  const [m] = sent;
  assert.ok(!/[\r\n]/.test(m.subject), m.subject);
  assert.ok(!m.html.includes("<b>") && m.html.includes("&#60;b&#62;"));
  for (const url of `${m.text} ${m.html}`.match(/https?:\/\/[^\s"<]+/g)) assert.ok(url.startsWith("https://www.zouza.ai/"), url);
  assert.match(m.headers["List-Unsubscribe"], /dashboard#emails/);
  assert.ok(m.text.includes(`/dashboard/messages/${id(2)}`));
});
await check("written in the person's language, English for one we don't have", async () => {
  const de = setup({ prefs: { locale: "de", alerts: true }, title: "Wohnung" });
  await notify("viewing_requests", id(6), de.deps);
  assert.equal(de.sent[0].subject, "Besichtigungsanfrage für Wohnung");
  assert.ok(de.sent[0].text.includes("Datum: 2027-01-10") && de.sent[0].html.includes('lang="de"'));
  const xx = setup({ prefs: { locale: "xx", alerts: true }, title: "Home" });
  await notify("messages", id(1), xx.deps);
  assert.equal(xx.sent[0].subject, "New message about Home");
});
await check("alerts off means no email", async () => {
  const off = setup({ prefs: { locale: "en", alerts: false } });
  assert.deepEqual(await notify("messages", id(1), off.deps), { sent: false, why: "alerts_off" });
  assert.deepEqual(await notify("viewing_requests", id(6), off.deps), { sent: false, why: "alerts_off" });
  assert.equal(off.sent.length, 0);
});
await check("every language has every text and placeholder", () => {
  const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? flat(v, `${p}${k}.`) : [[p + k, v]]));
  const en = new Map(flat(WORDS.en));
  for (const [l, w] of Object.entries(WORDS)) {
    const own = new Map(flat(w));
    for (const [k, v] of en) assert.deepEqual((own.get(k)?.match(/\{\w+\}/g) ?? []).sort(), (v.match(/\{\w+\}/g) ?? []).sort(), `${l}.${k}`);
  }
});
await check("sign-up and reset emails link only to our own confirm page, with balanced template blocks", () => {
  for (const [k, v] of Object.entries(AUTH_EMAILS).filter(([k]) => k.endsWith("content"))) {
    const links = [...v.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(links.length > 0 && links.every((l) => l.startsWith("https://www.zouza.ai/auth/confirm?token_hash={{ .TokenHash }}&type=")), k);
    assert.ok(!v.includes("supabase") && !v.includes("ConfirmationURL"));
    assert.equal((v.match(/\{\{ (if|with)\b/g) ?? []).length, (v.match(/\{\{ end \}\}/g) ?? []).length, k);
  }
});
console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
