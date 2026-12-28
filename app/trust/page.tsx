import { T } from "@/components/t";
import { ZMark } from "@/components/brand/z-mark";
import { Reveal } from "@/components/reveal";
import { AlertTriangle, Receipt, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import type { ComponentType, SVGProps } from "react";

export const metadata: Metadata = {
  title: "Trust & verification",
  description:
    "How to report a listing, how Zouza keeps prices clear, and why recommendations are not for sale.",
};

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const pillars: readonly { icon: Icon; title: string; text: string }[] = [
  {
    icon: ShieldCheck,
    title: "trust.report",
    text: "trust.reportText",
  },
  {
    icon: Receipt,
    title: "trust.pricing",
    text: "trust.pricingText",
  },
  {
    icon: ZMark,
    title: "trust.advice",
    text: "trust.adviceText",
  },
];

export default function TrustPage() {
  return (
    <div>
      <section className="border-b border-border bg-paper-2 py-16 md:py-20">
        <div className="container-page max-w-2xl">
          <Reveal>
            <p className="eyebrow"><T k="footer.trust" /></p>
            <h1 className="mt-3 text-4xl font-semibold text-ink sm:text-5xl">
              <T k="trust.title" />
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted">
              <T k="trust.intro" />
            </p>
          </Reveal>
        </div>
      </section>

      <section className="container-page py-16 md:py-20">
        <div className="grid gap-6 md:grid-cols-3">
          {pillars.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.06} className="h-full">
              <div className="flex h-full flex-col rounded-xl border border-border bg-surface p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-900 text-brand-300">
                  <p.icon className="h-5 w-5" aria-hidden />
                </span>
                <h2 className="mt-4 font-sans text-base font-semibold text-ink"><T k={p.title} /></h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted"><T k={p.text} /></p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="border-t border-border bg-paper-2 py-16 md:py-20">
        <div className="container-page max-w-2xl">
          <Reveal>
            <div className="flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-100 p-6">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden />
              <div>
                <h2 className="font-sans text-sm font-semibold text-ink">
                  <T k="trust.checkTitle" />
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">
                  <T k="trust.checkText" />
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
