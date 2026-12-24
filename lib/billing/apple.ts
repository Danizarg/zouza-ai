import "server-only";

import { appleStateFrom } from "@/lib/billing/apple-state";
import { ENTITLED_STATUSES, planForAppleProduct } from "@/lib/billing/plans";
import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";

/**
 * Plans bought inside the iPhone app. SERVER ONLY. The app sells them with Apple's in-app
 * purchase through RevenueCat; RevenueCat is the source of truth and tells us with a webhook.
 * `public.apple_subscriptions` is our copy of it, which the database reads to apply plan
 * limits, and only this file writes to it. Off until all three are set:
 *
 *   REVENUECAT_SECRET_KEY, REVENUECAT_WEBHOOK_AUTH, SUPABASE_SERVICE_ROLE_KEY
 */
const env = (name: string) => (process.env[name] ?? "").trim();

export const appleBillingEnabled = () =>
  Boolean(env("REVENUECAT_SECRET_KEY") && env("REVENUECAT_WEBHOOK_AUTH") && env("SUPABASE_SERVICE_ROLE_KEY"));

function admin() {
  return createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** True if the header carries the secret we gave RevenueCat to send with every webhook. */
export function webhookAuthorized(header: string | null): boolean {
  const expected = env("REVENUECAT_WEBHOOK_AUTH");
  if (!expected || !header) return false;
  // RevenueCat sends the value exactly as typed in its dashboard; allow it with or without "Bearer ".
  const given = Buffer.from(header.replace(/^Bearer /i, ""));
  const want = Buffer.from(expected.replace(/^Bearer /i, ""));
  return given.length === want.length && timingSafeEqual(given, want);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUserId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/**
 * Copies what RevenueCat says about this person into the database. Webhooks can arrive twice
 * or out of order, so this asks RevenueCat for the present state each time.
 */
export async function syncAppleUser(userId: string): Promise<{ plan: string; status: string }> {
  const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${env("REVENUECAT_SECRET_KEY")}`, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`revenuecat ${response.status}`);
  const body = (await response.json()) as { subscriber?: unknown };
  const state = appleStateFrom(body.subscriber, (id) => planForAppleProduct(id)?.id, new Date());

  const { error } = await admin()
    .from("apple_subscriptions")
    .upsert(
      {
        user_id: userId,
        product_id: state.productId,
        original_transaction_id: state.originalTransactionId,
        plan: state.plan,
        status: state.status,
        current_period_end: state.currentPeriodEnd,
        cancel_at_period_end: state.cancelAtPeriodEnd,
        is_sandbox: state.isSandbox,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  // 23503: the account was deleted. There is no row to keep, and none should come back.
  if (error && error.code !== "23503") throw new Error(`apple_subscriptions write: ${error.message}`);
  return { plan: state.plan, status: state.status };
}

/** True while the person has a plan from an in-app purchase. Used so nobody pays twice. */
export async function hasApplePlan(userId: string): Promise<boolean> {
  if (!appleBillingEnabled()) return false;
  const { data, error } = await admin()
    .from("apple_subscriptions")
    .select("status")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`apple_subscriptions read: ${error.message}`);
  return Boolean(data && ENTITLED_STATUSES.includes(data.status as string));
}
