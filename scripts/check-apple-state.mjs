// Checks lib/billing/apple-state.ts: how RevenueCat's subscriptions become a plan.
// Run: node --experimental-strip-types scripts/check-apple-state.mjs
import { appleStateFrom } from "../lib/billing/apple-state.ts";

const now = new Date("2026-12-24T12:00:00Z");
const day = 24 * 3600 * 1000;
const at = (offsetDays) => new Date(now.getTime() + offsetDays * day).toISOString();
const products = { "p.plus": "plus", "p.pro": "pro", "p.agency": "agency" };
const planOf = (id) => products[id];
const sub = (extra = {}) => ({ store: "app_store", expires_date: at(10), ...extra });

const cases = [
  ["nothing bought", { subscriptions: {} }, { plan: "free", status: "none" }],
  ["no subscriber at all", null, { plan: "free", status: "none" }],
  ["running plan", { subscriptions: { "p.plus": sub() } }, { plan: "plus", status: "active", cancelAtPeriodEnd: false }],
  ["switched off, still paid up", { subscriptions: { "p.pro": sub({ unsubscribe_detected_at: at(-2) }) } }, { plan: "pro", status: "active", cancelAtPeriodEnd: true }],
  ["ran out yesterday", { subscriptions: { "p.plus": sub({ expires_date: at(-1) }) } }, { plan: "free", status: "expired" }],
  ["card failed, Apple still retrying", { subscriptions: { "p.pro": sub({ expires_date: at(-1), grace_period_expires_date: at(5), billing_issues_detected_at: at(-1) }) } }, { plan: "pro", status: "past_due" }],
  ["grace period over", { subscriptions: { "p.pro": sub({ expires_date: at(-9), grace_period_expires_date: at(-2), billing_issues_detected_at: at(-9) }) } }, { plan: "free", status: "expired" }],
  ["refunded", { subscriptions: { "p.agency": sub({ refunded_at: at(-1) }) } }, { plan: "free", status: "expired" }],
  ["two running: higher wins", { subscriptions: { "p.plus": sub(), "p.agency": sub() } }, { plan: "agency", status: "active" }],
  ["old plan ended, new one running", { subscriptions: { "p.plus": sub({ expires_date: at(-30) }), "p.pro": sub() } }, { plan: "pro", status: "active" }],
  ["a product we do not sell", { subscriptions: { "other.thing": sub() } }, { plan: "free", status: "none" }],
  ["bought somewhere else (Stripe, Google)", { subscriptions: { "p.plus": sub({ store: "stripe" }) } }, { plan: "free", status: "none" }],
  ["sandbox purchase is marked", { subscriptions: { "p.plus": sub({ is_sandbox: true }) } }, { plan: "plus", isSandbox: true }],
  ["bad date is not a plan", { subscriptions: { "p.plus": sub({ expires_date: "soon" }) } }, { plan: "free", status: "expired" }],
];

let failed = 0;
for (const [name, subscriber, want] of cases) {
  const got = appleStateFrom(subscriber, planOf, now);
  const wrong = Object.entries(want).filter(([key, value]) => got[key] !== value);
  if (wrong.length) {
    failed++;
    console.log(`FAIL ${name}:`, wrong.map(([key, value]) => `${key} wanted ${value}, got ${got[key]}`).join("; "));
  } else {
    console.log(`ok   ${name}`);
  }
}
if (failed) process.exit(1);
console.log(`\nAll ${cases.length} cases pass.`);
