/**
 * What RevenueCat says a person has bought with an in-app purchase, turned into the one row
 * the database keeps. Pure on purpose (no imports, no network), so
 * scripts/check-apple-state.mjs can test it.
 *
 * RevenueCat's subscriber (GET /v1/subscribers/{id}) lists every subscription product the
 * person ever had, each with the date it runs until. A person has a plan while one of them
 * has not run out yet.
 */

export type AppleStatus = "active" | "past_due" | "expired" | "none";

export interface AppleSubscriptionState {
  plan: string;
  status: AppleStatus;
  productId: string | null;
  originalTransactionId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  isSandbox: boolean;
}

interface RcSubscription {
  expires_date?: string | null;
  grace_period_expires_date?: string | null;
  billing_issues_detected_at?: string | null;
  unsubscribe_detected_at?: string | null;
  refunded_at?: string | null;
  is_sandbox?: boolean;
  store?: string;
  store_transaction_id?: string | null;
}

/** Cheapest first, so the higher plan wins if a person somehow holds two. */
const RANK = ["plus", "pro", "agency"];

const NONE: AppleSubscriptionState = {
  plan: "free",
  status: "none",
  productId: null,
  originalTransactionId: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  isSandbox: false,
};

const time = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
};

/**
 * @param subscriber  the `subscriber` object from RevenueCat's response
 * @param planOf      maps an App Store product id to our plan id, or undefined for one we do not sell
 */
export function appleStateFrom(
  subscriber: unknown,
  planOf: (productId: string) => string | undefined,
  now: Date,
): AppleSubscriptionState {
  const subscriptions = (subscriber as { subscriptions?: Record<string, RcSubscription> } | null)?.subscriptions;
  if (!subscriptions || typeof subscriptions !== "object") return NONE;

  let best: { state: AppleSubscriptionState; rank: number } | null = null;
  let lastEnded: { state: AppleSubscriptionState; ended: number } | null = null;

  for (const [productId, sub] of Object.entries(subscriptions)) {
    const plan = planOf(productId);
    if (!plan || !sub || sub.store !== "app_store") continue;

    const expires = time(sub.expires_date);
    const grace = time(sub.grace_period_expires_date);
    // A refunded purchase gives nothing back, whatever date it was paid up to.
    const refunded = Boolean(sub.refunded_at);
    // Apple keeps retrying a card that failed for a while; the person keeps the plan until then.
    const until = Math.max(expires ?? 0, grace ?? 0) || null;
    const entitled = !refunded && until !== null && until > now.getTime();
    const inGrace = entitled && (expires ?? 0) <= now.getTime();

    const state: AppleSubscriptionState = {
      plan: entitled ? plan : "free",
      status: entitled ? (inGrace || sub.billing_issues_detected_at ? "past_due" : "active") : "expired",
      productId,
      originalTransactionId: sub.store_transaction_id ?? null,
      currentPeriodEnd: until ? new Date(until).toISOString() : null,
      cancelAtPeriodEnd: Boolean(sub.unsubscribe_detected_at),
      isSandbox: Boolean(sub.is_sandbox),
    };

    if (entitled) {
      const rank = RANK.indexOf(plan);
      if (!best || rank > best.rank) best = { state, rank };
    } else if (!lastEnded || (until ?? 0) > lastEnded.ended) {
      lastEnded = { state, ended: until ?? 0 };
    }
  }

  return best?.state ?? lastEnded?.state ?? NONE;
}
