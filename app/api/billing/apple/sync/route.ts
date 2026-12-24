import { appleBillingEnabled, syncAppleUser } from "@/lib/billing/apple";
import { payerFor, sameOrigin } from "@/lib/billing/server";
import { NextResponse } from "next/server";

/**
 * POST /api/billing/apple/sync — the app calls this right after a purchase or a restore, so
 * the new plan counts straight away instead of when RevenueCat's webhook arrives. It only
 * ever looks at the signed-in person.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!appleBillingEnabled()) return NextResponse.json({ error: "off" }, { status: 503 });
  const payer = await payerFor(request);
  if (!payer) return NextResponse.json({ error: "signed_out" }, { status: 401 });
  if (payer.viaCookie && !sameOrigin(request)) return new Response("Forbidden", { status: 403 });

  try {
    return NextResponse.json(await syncAppleUser(payer.id));
  } catch (e) {
    console.error("[billing/apple/sync] failed", e);
    return NextResponse.json({ error: "try_again" }, { status: 502 });
  }
}
