import { Button, buttonClasses } from "@/components/ui/button";
import { requireViewer } from "@/lib/auth/server";
import { ENTITLED_STATUSES, planName } from "@/lib/billing/plans";
import { billingEnabled, customerIdFor, syncCustomer } from "@/lib/billing/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string; problem?: string }>;
}) {
  if (!billingEnabled()) notFound();
  const viewer = await requireViewer("/dashboard/billing");
  if (!viewer) notFound();
  const { paid, problem } = await searchParams;

  if (paid) {
    // Back from checkout, possibly before Stripe's webhook: ask Stripe now.
    try {
      const customer = await customerIdFor(viewer.id);
      if (customer) await syncCustomer(customer);
    } catch (e) {
      console.warn("[billing] sync after checkout failed; the webhook will catch up", e);
    }
  }

  const supabase = await getSupabaseServerClient();
  const { data } = (await supabase
    ?.from("subscriptions")
    .select("plan, status, current_period_end, cancel_at_period_end")
    .eq("user_id", viewer.id)
    .maybeSingle()) ?? { data: null };

  // A plan bought in the iPhone app is billed and cancelled by Apple, not by Stripe.
  const { data: apple } = (await supabase
    ?.from("apple_subscriptions")
    .select("plan, status, current_period_end, cancel_at_period_end")
    .eq("user_id", viewer.id)
    .maybeSingle()) ?? { data: null };
  const viaApple = Boolean(apple && ENTITLED_STATUSES.includes(apple.status as string));
  const shown = viaApple ? apple : data;

  const paying = Boolean(shown && ENTITLED_STATUSES.includes(shown.status as string));
  const plan = paying ? planName(shown!.plan as string) : "Free";
  const until = shown?.current_period_end ? formatDate(shown.current_period_end as string) : null;

  return (
    <div className="container-page max-w-3xl py-8 md:py-10">
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl">Plan and billing</h1>

      {problem ? (
        <p role="alert" className="mt-4 text-sm text-danger">
          We couldn&rsquo;t open Stripe just now. Please try again in a moment.
        </p>
      ) : null}
      {paid && !paying ? (
        <p role="status" className="mt-4 text-sm text-ink-2">
          Thank you. Your plan will show here as soon as Stripe confirms the payment.
        </p>
      ) : null}

      <div className="mt-6 rounded-xl border border-border bg-surface p-6">
        <p className="eyebrow">Your plan</p>
        <p className="mt-2 font-display text-3xl font-semibold text-ink">{plan}</p>
        {shown?.status === "past_due" ? (
          <p className="mt-2 text-sm text-danger">
            Your last payment didn&rsquo;t go through. Update your card to keep your plan.
          </p>
        ) : null}
        {paying && until ? (
          <p className="mt-2 text-sm text-muted">
            {shown!.cancel_at_period_end ? `Cancelled. You keep it until ${until}.` : `Renews on ${until}.`}
          </p>
        ) : null}
        {viaApple ? (
          <p className="mt-2 text-sm text-muted">
            Bought in the Zouza app and billed by Apple. To change or cancel it, open Settings on your iPhone,
            tap your name, then Subscriptions.
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-3">
          {viaApple ? null : paying ? (
            <form method="post" action="/api/billing/portal">
              <Button type="submit">Manage or cancel</Button>
            </form>
          ) : (
            <Link href="/pricing#plans" className={buttonClasses("primary", "md")}>
              See the plans
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
