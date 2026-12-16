import { billingEnabled, customerIdFor, payerFor, sameOrigin, stripe } from "@/lib/billing/server";
import { NextResponse } from "next/server";

/** POST /api/billing/portal — Stripe's page for changing the card, getting invoices or cancelling. */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  if (!billingEnabled()) return to("/dashboard");

  const payer = await payerFor(request);
  if (!payer) return to("/auth/sign-in?next=/dashboard/billing");
  if (payer.viaCookie && !sameOrigin(request)) return new Response("Forbidden", { status: 403 });

  try {
    const customer = await customerIdFor(payer.id);
    if (!customer) return to("/pricing");
    const session = await stripe().billingPortal.sessions.create({
      customer,
      return_url: `${new URL(request.url).origin}/dashboard/billing`,
    });
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    console.error("[billing/portal] failed", e);
    return to("/dashboard/billing?problem=1");
  }
}
