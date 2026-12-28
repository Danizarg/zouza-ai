import { Price, T } from "@/components/t";
import { Button } from "@/components/ui/button";
import { PAID_PLANS } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";
import { CheckCircle2 } from "lucide-react";

/** A plan's promise (lib/billing/plans.ts) in the reader's language. */
function Feature({ text }: { text: string }) {
  const listings = /^(\d+) live listings$/.exec(text);
  if (listings) return <T k="pricing.liveListings" params={{ n: listings[1] }} />;
  const photos = /^(\d+) photos per home$/.exec(text);
  if (photos) return <T k="pricing.photosPerHome" params={{ n: photos[1] }} />;
  if (text === "AI virtual staging and redesign") return <T k="pricing.staging" />;
  if (text === "Everything in Free") return <T k="pricing.everythingFree" />;
  return <>{text}</>;
}

/** The paid plans on /pricing. Each button is a plain form post: the server sends the person on to Stripe. */
export function PlansSection({ problem }: { problem: boolean }) {
  return (
    <section id="plans" className="border-t border-border py-16 md:py-20">
      <div className="container-page">
        <div className="max-w-2xl">
          <p className="eyebrow"><T k="pricing.moreHomes" /></p>
          <h2 className="mt-3 text-3xl font-semibold text-ink"><T k="pricing.plansTitle" /></h2>
          <p className="mt-3 text-muted">
            <T k="pricing.plansIntro" />
          </p>
          {problem ? (
            <p role="alert" className="mt-4 text-sm text-danger">
              <T k="pricing.paymentProblem" />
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
                <span className="font-display text-4xl font-semibold text-ink"><Price amount={plan.amount / 100} digits={2} /></span>
                <span className="text-sm text-muted"><T k="pricing.perMonthVat" /></span>
              </p>
              <p className="mt-2 text-sm text-muted"><T k={`pricing.tagline.${plan.id}`} /></p>
              <ul className="mt-6 flex-1 space-y-3">
                {plan.features.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-ink-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                    <Feature text={item} />
                  </li>
                ))}
              </ul>
              <form method="post" action="/api/billing/checkout" className="mt-8">
                <input type="hidden" name="plan" value={plan.id} />
                <Button type="submit" variant={plan.highlighted ? "primary" : "outline"} className="w-full">
                  <T k="pricing.choose" params={{ plan: plan.name }} />
                </Button>
              </form>
            </div>
          ))}
        </div>

        <p className="mt-6 text-sm text-muted">
          <T
            k="pricing.moreThan"
            parts={{
              email: (
                <a className="underline" href="mailto:info@zouza.ai">
                  info@zouza.ai
                </a>
              ),
            }}
          />
        </p>
      </div>
    </section>
  );
}
