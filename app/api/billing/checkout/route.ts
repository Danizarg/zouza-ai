import { hasApplePlan } from "@/lib/billing/apple";
import { paidPlan } from "@/lib/billing/plans";
import {
  billingEnabled,
  currentSubscription,
  ensureCustomer,
  expireOpenCheckouts,
  payerFor,
  priceIdFor,
  sameOrigin,
  stripe,
} from "@/lib/billing/server";
import { ENTITLED_STATUSES } from "@/lib/billing/plans";
import { NextResponse } from "next/server";

/**
 * POST /api/billing/checkout — the "Choose plan" form on /pricing. Sends the person
 * to Stripe's own payment page, or to Stripe's portal if they already pay for a plan.
 * Card details never touch Zouza.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  if (!billingEnabled()) return to("/pricing");

  const payer = await payerFor(request);
  if (!payer) return to("/auth/sign-in?next=/pricing");
  if (payer.viaCookie && !sameOrigin(request)) return new Response("Forbidden", { status: 403 });

  const form = await request.formData().catch(() => null);
  const plan = paidPlan(form?.get("plan"));
  if (!plan) return to("/pricing");

  try {
    // Already paying through the App Store: a second plan here would charge them twice.
    if (await hasApplePlan(payer.id)) return to("/dashboard/billing");

    const customer = await ensureCustomer(payer);
    const origin = new URL(request.url).origin;

    // One subscription per person: changing or cancelling happens in the portal.
    const existing = await currentSubscription(customer);
    if (existing && [...ENTITLED_STATUSES, "unpaid", "paused"].includes(existing.status)) {
      const portal = await stripe().billingPortal.sessions.create({
        customer,
        return_url: `${origin}/dashboard/billing`,
      });
      return NextResponse.redirect(portal.url, 303);
    }

    // Only one payment page at a time, so two tabs can't end in two subscriptions.
    await expireOpenCheckouts(customer);
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: payer.id,
      line_items: [{ price: await priceIdFor(plan), quantity: 1 }],
      subscription_data: { metadata: { user_id: payer.id } },
      allow_promotion_codes: true,
      // VAT on top of the price, worked out from the address. Businesses can enter their VAT number.
      automatic_tax: { enabled: true },
      billing_address_collection: "required",
      customer_update: { address: "auto", name: "auto" },
      tax_id_collection: { enabled: true },
      success_url: `${origin}/dashboard/billing?paid=1`,
      cancel_url: `${origin}/pricing`,
    });
    if (!session.url) throw new Error("checkout session has no url");
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    console.error("[billing/checkout] failed", e);
    return to("/pricing?problem=1");
  }
}
