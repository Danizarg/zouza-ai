import { ZMark } from "@/components/brand/z-mark";
import { Reveal } from "@/components/reveal";
import { AlertTriangle, Receipt, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import type { ComponentType, SVGProps } from "react";

export const metadata: Metadata = {
  title: "Trust & verification",
  description:
    "How to report a listing, how Zouza keeps prices clear, and why Suzi's recommendations are not for sale.",
};

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const pillars: readonly { icon: Icon; title: string; text: string }[] = [
  {
    icon: ShieldCheck,
    title: "Report and block",
    text: "Report a listing or a message and we review it within 24 hours. Block anyone you don't want to hear from.",
  },
  {
    icon: Receipt,
    title: "Honest pricing",
    text: "Rent, utilities and deposit shown before you enquire. No commission, no booking fee. Listing and searching are free.",
  },
  {
    icon: ZMark,
    title: "Suzi's advice is not for sale",
    text: "Payment never influences Suzi's recommendations. Promoted listings are always labelled.",
  },
];

export default function TrustPage() {
  return (
    <div>
      <section className="border-b border-border bg-paper-2 py-16 md:py-20">
        <div className="container-page max-w-2xl">
          <Reveal>
            <p className="eyebrow">Trust</p>
            <h1 className="mt-3 text-4xl font-semibold text-ink sm:text-5xl">
              Trust what you see.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted">
              How Zouza handles problems, keeps prices clear and keeps Suzi independent.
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
                <h2 className="mt-4 font-sans text-base font-semibold text-ink">{p.title}</h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{p.text}</p>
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
                  Check before you pay.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">
                  Zouza does not currently verify owners or homes. It is an intermediary
                  and does not process payments, hold deposits or give legal, tax or
                  financial advice. Always check independently before signing or paying.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
