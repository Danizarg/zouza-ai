/**
 * The paid plans, in one place. Prices are euros a month, before VAT: Stripe Tax adds
 * the VAT on top at checkout.
 *
 * `features` is what the pricing page promises, so only list what the product
 * actually does today. The listing and photo limits are enforced by the database
 * (supabase/migrations/0013_plan_limits.sql): change them in both places.
 */
export type PaidPlanId = "plus" | "pro" | "agency";
export type PlanId = "free" | PaidPlanId | "enterprise";

export interface PaidPlan {
  id: PaidPlanId;
  name: string;
  /** In cents. */
  amount: number;
  price: string;
  /** Finds this plan's price in Stripe. A new amount needs a new key. */
  lookupKey: string;
  /** The same plan as an in-app purchase on the iPhone app (App Store Connect product id). */
  appleProductId: string;
  listings: number;
  photos: number;
  tagline: string;
  features: string[];
  highlighted?: boolean;
}

export const PAID_PLANS: PaidPlan[] = [
  {
    id: "plus",
    name: "Plus",
    amount: 999,
    price: "€9.99",
    lookupKey: "zouza_plus_monthly_999_exvat",
    appleProductId: "ai.zouza.app.plus.monthly",
    listings: 2,
    photos: 20,
    tagline: "For a second home on the market.",
    features: ["2 live listings", "20 photos per home", "Everything in Free"],
  },
  {
    id: "pro",
    name: "Pro",
    amount: 2499,
    price: "€24.99",
    lookupKey: "zouza_pro_monthly_2499_exvat",
    appleProductId: "ai.zouza.app.pro.monthly",
    listings: 5,
    photos: 20,
    tagline: "For owners with a few properties.",
    features: ["5 live listings", "20 photos per home", "AI virtual staging and redesign", "Everything in Free"],
    highlighted: true,
  },
  {
    id: "agency",
    name: "Agency",
    amount: 7999,
    price: "€79.99",
    lookupKey: "zouza_agency_monthly_7999_exvat",
    appleProductId: "ai.zouza.app.agency.monthly",
    listings: 50,
    photos: 40,
    tagline: "For agencies and larger portfolios.",
    features: ["50 live listings", "40 photos per home", "AI virtual staging and redesign", "Everything in Free"],
  },
];

export const paidPlan = (id: unknown): PaidPlan | undefined => PAID_PLANS.find((p) => p.id === id);
export const planForLookupKey = (key: string | null | undefined): PaidPlan | undefined =>
  PAID_PLANS.find((p) => p.lookupKey === key);

export const planForAppleProduct = (id: string | null | undefined): PaidPlan | undefined =>
  PAID_PLANS.find((p) => p.appleProductId === id);

export function planName(id: string): string {
  if (id === "enterprise") return "Enterprise";
  return paidPlan(id)?.name ?? "Free";
}

/** Stripe statuses during which the person keeps what they pay for. */
export const ENTITLED_STATUSES = ["active", "trialing", "past_due"];
