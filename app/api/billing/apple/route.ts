import { appleBillingEnabled, isUserId, syncAppleUser, webhookAuthorized } from "@/lib/billing/apple";

/**
 * POST /api/billing/apple — RevenueCat calls this when someone buys, renews, cancels, is
 * refunded or stops paying for a plan in the iPhone app. The secret header proves it is
 * RevenueCat. The event only says who to look at; the plan comes from asking RevenueCat.
 * A 500 makes RevenueCat try again later.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!appleBillingEnabled()) return new Response("In-app purchases are off.", { status: 503 });
  if (!webhookAuthorized(request.headers.get("authorization"))) return new Response("Unauthorized.", { status: 401 });

  const body = (await request.json().catch(() => null)) as { event?: Record<string, unknown> } | null;
  const event = body?.event;
  if (!event || typeof event !== "object") return new Response("No event.", { status: 400 });

  // The app signs people in to RevenueCat with their Zouza id. A purchase can also move from one
  // id to another (a transfer), so look at every id the event names.
  const named = [
    event.app_user_id,
    event.original_app_user_id,
    ...(Array.isArray(event.aliases) ? event.aliases : []),
    ...(Array.isArray(event.transferred_from) ? event.transferred_from : []),
    ...(Array.isArray(event.transferred_to) ? event.transferred_to : []),
  ];
  const people = [...new Set(named.filter(isUserId))].slice(0, 10);
  if (people.length === 0) return new Response("Ignored.");

  try {
    for (const id of people) await syncAppleUser(id);
  } catch (e) {
    console.error("[billing/apple] failed", event.type, e);
    return new Response("Try again.", { status: 500 });
  }
  return new Response("OK");
}
