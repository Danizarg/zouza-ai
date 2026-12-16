import { billingEnabled, stripe, syncCustomer } from "@/lib/billing/server";
import type Stripe from "stripe";

/**
 * POST /api/billing/webhook — Stripe calls this when a subscription starts, changes,
 * fails or ends. The signature proves it is Stripe. A 500 makes Stripe try again later.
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
