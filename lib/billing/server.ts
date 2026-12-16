import "server-only";

import { ENTITLED_STATUSES, planForLookupKey, type PaidPlan } from "@/lib/billing/plans";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

/**
 * Stripe subscriptions. SERVER ONLY. Payments are off until all three are set:
 *
 *   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY
 *
 * Stripe is the source of truth. `public.subscriptions` is a copy of it that the
 * database reads to apply plan limits, and only this file writes to it.
 */
const env = (name: string) => (process.env[name] ?? "").trim();

export const billingEnabled = () =>
  Boolean(env("STRIPE_SECRET_KEY") && env("STRIPE_WEBHOOK_SECRET") && env("SUPABASE_SERVICE_ROLE_KEY"));

export function stripe(): Stripe {
  // STRIPE_API_BASE is for tests only: a local stand-in for api.stripe.com.
  const base = env("STRIPE_API_BASE");
  if (!base) return new Stripe(env("STRIPE_SECRET_KEY"));
  const url = new URL(base);
  return new Stripe(env("STRIPE_SECRET_KEY"), {
    host: url.hostname,
    port: Number(url.port),
    protocol: url.protocol === "http:" ? "http" : "https",
  });
}

function admin() {
  return createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface Payer {
  id: string;
  email: string | null;
  /** True when the person was identified by the browser's cookies, not a bearer token. */
  viaCookie: boolean;
}

export async function payerFor(request: Request): Promise<Payer | null> {
  const bearer = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (bearer) {
    const client = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await client.auth.getUser(bearer);
    return data.user ? { id: data.user.id, email: data.user.email ?? null, viaCookie: false } : null;
  }
  const server = await getSupabaseServerClient();
  const user = (await server?.auth.getUser())?.data.user;
  return user ? { id: user.id, email: user.email ?? null, viaCookie: true } : null;
}

/** A form on another site must not be able to act with this person's cookies. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return origin !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** The person's Stripe customer id, or null if they have never opened checkout. */
export async function customerIdFor(userId: string): Promise<string | null> {
  const { data, error } = await admin()
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`subscriptions read: ${error.message}`);
  return (data?.stripe_customer_id as string | undefined) ?? null;
}

export async function ensureCustomer(payer: Payer): Promise<string> {
  const existing = await customerIdFor(payer.id);
  if (existing) return existing;
  // The idempotency key makes two quick clicks share one customer.
  const customer = await stripe().customers.create(
    { email: payer.email ?? undefined, metadata: { user_id: payer.id } },
    { idempotencyKey: `zouza-customer-${payer.id}` },
  );
  const { error } = await admin()
    .from("subscriptions")
    .upsert({ user_id: payer.id, stripe_customer_id: customer.id }, { onConflict: "user_id" });
  if (error) throw new Error(`subscriptions write: ${error.message}`);
  return customer.id;
}

/** The plan's price in Stripe, created on first use so nothing has to be set up by hand. */
export async function priceIdFor(plan: PaidPlan): Promise<string> {
  const client = stripe();
  const found = await client.prices.list({ lookup_keys: [plan.lookupKey], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const price = await client.prices.create(
    {
      currency: "eur",
      unit_amount: plan.amount,
      recurring: { interval: "month" },
      lookup_key: plan.lookupKey,
      product_data: { name: `Zouza ${plan.name}` },
    },
    { idempotencyKey: `zouza-price-${plan.lookupKey}` },
  );
  return price.id;
}

/** The subscription that counts for a customer: a live one if there is one, else the newest. */
export async function currentSubscription(customerId: string): Promise<Stripe.Subscription | null> {
  const { data } = await stripe().subscriptions.list({ customer: customerId, status: "all", limit: 20 });
  return data.find((s) => ENTITLED_STATUSES.includes(s.status)) ?? data[0] ?? null;
}

/**
 * Copies what Stripe says about this customer into the database. Webhooks can arrive
 * twice or out of order, so this asks Stripe for the present state each time.
 */
export async function syncCustomer(customerId: string): Promise<void> {
  const subscription = await currentSubscription(customerId);
  const item = subscription?.items.data[0];
  const entitled = subscription ? ENTITLED_STATUSES.includes(subscription.status) : false;
  const plan = entitled ? planForLookupKey(item?.price.lookup_key) : undefined;
  if (entitled && !plan) throw new Error(`unknown price on ${subscription?.id}: ${item?.price.lookup_key}`);

  const periodEnd = item?.current_period_end;
  // An update, not an upsert: after an account is deleted there is no row, and none should come back.
  const { error } = await admin()
    .from("subscriptions")
    .update({
      stripe_subscription_id: subscription?.id ?? null,
      plan: plan?.id ?? "free",
      status: subscription?.status ?? "none",
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      cancel_at_period_end: Boolean(subscription?.cancel_at_period_end || subscription?.cancel_at),
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_customer_id", customerId);
  if (error) throw new Error(`subscriptions update: ${error.message}`);
}

/** Stops all charging for a person, now. Used before their account is deleted. */
export async function cancelSubscriptionsFor(userId: string): Promise<void> {
  if (!billingEnabled()) return;
  const customerId = await customerIdFor(userId);
  if (!customerId) return;
  const client = stripe();
  const { data } = await client.subscriptions.list({ customer: customerId, limit: 100 });
  for (const s of data) await client.subscriptions.cancel(s.id);
}
