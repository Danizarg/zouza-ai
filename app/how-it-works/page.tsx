import { T } from "@/components/t";
import { ZMark } from "@/components/brand/z-mark";
import { Reveal } from "@/components/reveal";
import { ArrowRight, Home, KeyRound, ListChecks, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ComponentType, SVGProps } from "react";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "Tell Zouza what you need. She searches the homes, explains every match and connects you with the owner. Listing and searching are free.",
};

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const steps: readonly { icon: Icon; title: string; text: string }[] = [
  {
    icon: ZMark,
    title: "how.tell",
    text: "how.tellText",
  },
  {
    icon: Search,
    title: "how.finds",
    text: "how.findsText",
  },
  {
    icon: ListChecks,
    title: "how.why",
    text: "how.whyText",
  },
  {
    icon: KeyRound,
    title: "how.happen",
    text: "how.happenText",
  },
];

const doors: readonly { icon: Icon; title: string; next: string; href: string }[] = [
  {
    icon: Search,
    title: "nav.findHome",
    next: "about.findText",
    href: "/ai-search",
  },
  {
    icon: Home,
    title: "nav.listHome",
    next: "about.listText",
    href: "/list-with-ai",
  },
];

export default function HowItWorksPage() {
  return (
    <div>
      <section className="border-b border-border bg-paper-2 py-16 md:py-20">
        <div className="container-page max-w-2xl">
          <Reveal>
            <p className="eyebrow"><T k="nav.howItWorks" /></p>
            <h1 className="mt-3 text-4xl font-semibold text-ink sm:text-5xl">
              <T k="how.title" />
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted">
              <T k="how.intro" />
            </p>
          </Reveal>
        </div>
      </section>

      <section className="container-page py-16 md:py-20">
        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <li key={step.title} className="h-full">
              <Reveal delay={i * 0.08} className="h-full">
                <div className="h-full border-t-2 border-brand-500 pt-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-900 text-brand-300">
                    <step.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h2 className="mt-4 font-sans text-base font-semibold text-ink"><T k={step.title} /></h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted"><T k={step.text} /></p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-border bg-brand-900 py-16 text-paper md:py-20">
        <div className="container-page">
          <Reveal>
            <p className="eyebrow text-brand-300"><T k="how.startHere" /></p>
            <h2 className="mt-3 text-3xl font-semibold sm:text-4xl"><T k="how.twoDoors" /></h2>
          </Reveal>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {doors.map((door, i) => (
              <Reveal key={door.title} delay={i * 0.08} className="h-full">
                <Link
                  href={door.href}
                  className="group flex h-full flex-col rounded-xl border border-brand-700 bg-brand-900 p-6 transition-colors hover:border-brand-400"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-500 text-white">
                    <door.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="mt-6 flex items-center gap-2 font-display text-2xl font-semibold text-paper">
                    <T k={door.title} />
                    <ArrowRight
                      className="h-5 w-5 text-brand-300 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                  <span className="mt-1.5 block text-sm leading-relaxed text-brand-200"><T k={door.next} /></span>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-12 md:py-16">
        <Reveal>
          <p className="max-w-2xl text-lg leading-relaxed text-ink-2">
            <T k="how.free" />
          </p>
          <Link
            href="/pricing"
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            <T k="how.seePricing" />
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Link>
        </Reveal>
      </section>
    </div>
  );
}
