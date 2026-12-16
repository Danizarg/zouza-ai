import { Button } from "@/components/ui/button";
import { PAID_PLANS } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";
import { CheckCircle2 } from "lucide-react";

/** The paid plans on /pricing. Each button is a plain form post: the server sends the person on to Stripe. */
export function PlansSection({ problem }: { problem: boolean }) {
  return (
    <section id="plans" className="border-t border-border py-16 md:py-20">
      <div className="container-page">
        <div className="max-w-2xl">
          <p className="eyebrow">More homes to list</p>
          <h2 className="mt-3 text-3xl font-semibold text-ink">Plans for owners and agencies</h2>
          <p className="mt-3 text-muted">
            Your first live listing is free. Paid plans are monthly and you can cancel at any time.
            Prices are before VAT, which is added at checkout where it applies.
          </p>
          {problem ? (
            <p role="alert" className="mt-4 text-sm text-danger">
              We couldn&rsquo;t open the payment page. You haven&rsquo;t been charged. Please try
              again, or write to info@zouza.ai.
            </p>
          ) : null}
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {PAID_PLANS.map((plan) => (
            <div
              key={plan.id}
              className={cn(
                "flex flex-col rounded-xl bg-surface p-7",
                plan.highlighted ? "border-2 border-brand-500" : "border border-border",
              )}
            >
              <p className="eyebrow">{plan.name}</p>
              <p className="mt-4 flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-semibold text-ink">{plan.price}</span>
                <span className="text-sm text-muted">/ month + VAT</span>
              </p>
              <p className="mt-2 text-sm text-muted">{plan.tagline}</p>
              <ul className="mt-6 flex-1 space-y-3">
                {plan.features.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-ink-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
              <form method="post" action="/api/billing/checkout" className="mt-8">
                <input type="hidden" name="plan" value={plan.id} />
                <Button type="submit" variant={plan.highlighted ? "primary" : "outline"} className="w-full">
                  Choose {plan.name}
                </Button>
              </form>
            </div>
          ))}
        </div>

        <p className="mt-6 text-sm text-muted">
          Need more than 50 listings? Write to{" "}
          <a className="underline" href="mailto:info@zouza.ai">
            info@zouza.ai
          </a>
          . Payments are handled by Stripe; Zouza never sees your card number.
        </p>
      </div>
    </section>
  );
}
