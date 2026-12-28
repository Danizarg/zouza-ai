import { Price, T } from "@/components/t";
import { PlansSection } from "@/components/billing/plans-section";
import { Reveal } from "@/components/reveal";
import { buttonClasses } from "@/components/ui/button";
import { billingEnabled } from "@/lib/billing/server";
import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export function generateMetadata(): Metadata {
  return {
    title: "Pricing",
    description: billingEnabled()
      ? "Free to search and free to list your first home. Monthly plans for more. No commission."
      : "Zouza is free: free to search, free to list, no commission.",
  };
}

const ownerIncludes = [1, 2, 3, 4, 5].map((n) => `pricing.owner${n}`);

const seekerIncludes = [1, 2, 3, 4].map((n) => `pricing.seeker${n}`);

const example = [
  { dt: "price.rent", amount: 1200 },
  { dt: "price.utilities", amount: 150 },
  { dt: "price.deposit", amount: 1200 },
  { dt: "price.zouzaFee", amount: 0 },
] as const;

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ problem?: string }>;
}) {
  const paid = billingEnabled();
  const problem = Boolean((await searchParams).problem);
  return (
    <div>
      <section className="border-b border-border bg-paper-2 py-16 md:py-20">
        <div className="container-page max-w-2xl">
          <Reveal>
            <p className="eyebrow"><T k="pricing.eyebrow" /></p>
            <h1 className="mt-3 text-4xl font-semibold text-ink sm:text-5xl">
              <T k={paid ? "pricing.titlePaid" : "pricing.titleFree"} />
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted">
              <T k={paid ? "pricing.introPaid" : "pricing.introFree"} />
            </p>
          </Reveal>
        </div>
      </section>

      <section className="container-page py-16 md:py-20">
        <div className="grid gap-6 lg:grid-cols-2">
          <Reveal className="h-full">
            <div className="flex h-full flex-col rounded-xl border-2 border-brand-500 bg-surface p-7">
              <p className="eyebrow"><T k="pricing.forOwners" /></p>
              <p className="mt-4 flex items-baseline gap-1.5">
                <span className="font-display text-5xl font-semibold text-ink"><T k="pricing.free" /></span>
              </p>
              <p className="mt-2 text-sm text-muted">
                <T k={paid ? "pricing.ownerPaid" : "pricing.ownerFree"} />
              </p>
              <ul className="mt-6 flex-1 space-y-3">
                {ownerIncludes.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-ink-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                    <T k={item} />
                  </li>
                ))}
              </ul>
              <Link href="/list-with-ai" className={buttonClasses("primary", "md", "mt-8 w-full")}>
                <T k="home.listWith" />
              </Link>
            </div>
          </Reveal>

          <Reveal delay={0.08} className="h-full">
            <div className="flex h-full flex-col rounded-xl border border-border bg-surface p-7">
              <p className="eyebrow"><T k="pricing.forSeekers" /></p>
              <p className="mt-4 flex items-baseline gap-1.5">
                <span className="font-display text-5xl font-semibold text-ink"><T k="pricing.free" /></span>
              </p>
              <p className="mt-2 text-sm text-muted"><T k="pricing.always" /></p>
              <ul className="mt-6 flex-1 space-y-3">
                {seekerIncludes.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-ink-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                    <T k={item} />
                  </li>
                ))}
              </ul>
              <Link href="/ai-search" className={buttonClasses("outline", "md", "mt-8 w-full")}>
                <T k="nav.findHome" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {paid ? <PlansSection problem={problem} /> : null}

      <section className="border-t border-border bg-paper-2 py-16 md:py-20">
        <div className="container-page grid gap-10 lg:grid-cols-2">
          <Reveal>
            <h2 className="text-2xl font-semibold text-ink"><T k="pricing.tenantPays" /></h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              <T k="pricing.tenantPaysText" />
            </p>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="rounded-xl border border-border bg-surface p-6">
              <p className="eyebrow"><T k="pricing.example" /></p>
              <dl className="mt-4 space-y-2.5 text-sm">
                {example.map((row) => (
                  <div key={row.dt} className="flex justify-between">
                    <dt className="text-muted"><T k={row.dt} /></dt>
                    <dd className="font-medium text-ink"><Price amount={row.amount} /></dd>
                  </div>
                ))}
                <div className="mt-3 flex justify-between border-t border-border pt-3">
                  <dt className="font-semibold text-ink"><T k="price.total" /></dt>
                  <dd className="font-display text-lg font-semibold text-brand-600"><Price amount={2550} /></dd>
                </div>
              </dl>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                <T k="pricing.illustrative" />
              </p>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
