import { billingEnabled, endSubscriptionPaidBy, stripe, syncCustomer } from "@/lib/billing/server";
import type Stripe from "stripe";

/**
 * POST /api/billing/webhook — Stripe calls this when a subscription starts, changes,
 * fails or ends, and when a payment is refunded, disputed or flagged as fraud. The
 * signature proves it is Stripe. A 500 makes Stripe try again later.
 */
export const dynamic = "force-dynamic";

const HANDLED = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

/** The payment behind an event that should end a paid plan, or null if it shouldn't. */
async function reversedPayment(event: Stripe.Event): Promise<string | null> {
  const id = (ref: string | { id: string } | null | undefined) =>
    typeof ref === "string" ? ref : (ref?.id ?? null);
  switch (event.type) {
    case "charge.refunded":
      // A partial refund (a goodwill credit, say) leaves the plan alone.
      return event.data.object.refunded ? id(event.data.object.payment_intent) : null;
    case "charge.dispute.created":
    case "radar.early_fraud_warning.created": {
      const { payment_intent, charge } = event.data.object;
      return id(payment_intent) ?? id((await stripe().charges.retrieve(id(charge)!)).payment_intent);
    }
    default:
      return null;
  }
}

const REVERSALS = new Set(["charge.refunded", "charge.dispute.created", "radar.early_fraud_warning.created"]);

export async function POST(request: Request) {
  if (!billingEnabled()) return new Response("Payments are off.", { status: 503 });

  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      (process.env.STRIPE_WEBHOOK_SECRET ?? "").trim(),
    );
  } catch {
    return new Response("Bad signature.", { status: 400 });
  }

  if (REVERSALS.has(event.type)) {
    try {
      const payment = await reversedPayment(event);
      if (payment) await endSubscriptionPaidBy(payment);
    } catch (e) {
      console.error("[billing/webhook] failed", event.type, e);
      return new Response("Try again.", { status: 500 });
    }
    return new Response("OK");
  }

  if (!HANDLED.has(event.type)) return new Response("Ignored.");
  const object = event.data.object as { customer?: string | { id: string } | null };
  const customer = typeof object.customer === "string" ? object.customer : object.customer?.id;
  if (!customer) return new Response("No customer.");

  try {
    await syncCustomer(customer);
  } catch (e) {
    console.error("[billing/webhook] failed", event.type, e);
    return new Response("Try again.", { status: 500 });
  }
  return new Response("OK");
}
