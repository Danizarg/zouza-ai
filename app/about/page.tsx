import { T } from "@/components/t";
import { Reveal } from "@/components/reveal";
import { ArrowRight, BadgeCheck, Handshake, Home, Receipt, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About Zouza",
  description:
    "Zouza is an AI-first home marketplace, starting in Spain. Clear prices with zero Zouza fee, and owners you deal with directly.",
};

const pillars = [
  {
    icon: BadgeCheck,
    title: "about.real",
    text: "about.realText",
  },
  {
    icon: Receipt,
    title: "about.prices",
    text: "about.pricesText",
  },
  {
    icon: Handshake,
    title: "about.direct",
    text: "about.directText",
  },
] as const;

const doors = [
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
] as const;

export default function AboutPage() {
  return (
    <div>
      <section className="border-b border-border bg-paper-2 py-16 md:py-20">
        <div className="container-page max-w-2xl">
          <Reveal>
            <p className="eyebrow"><T k="about.eyebrow" /></p>
            <h1 className="mt-3 text-4xl font-semibold text-ink sm:text-5xl">
              <T k="about.title" />
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted">
              <T k="about.intro" />
            </p>
          </Reveal>
        </div>
      </section>

      <section className="container-page py-16 md:py-20">
        <div className="grid gap-6 md:grid-cols-3">
          {pillars.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.07} className="h-full">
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

      <section className="border-y border-border bg-brand-900 py-16 text-paper md:py-20">
        <div className="container-page max-w-2xl">
          <Reveal>
            <p className="eyebrow text-brand-300"><T k="about.role" /></p>
            <h2 className="mt-3 text-3xl font-semibold sm:text-4xl"><T k="about.intermediary" /></h2>
            <p className="mt-4 text-lg leading-relaxed text-brand-200">
              <T k="about.intermediaryText" />
            </p>
          </Reveal>
        </div>
      </section>

      <section className="container-page py-16 md:py-20">
        <div className="grid gap-5 sm:grid-cols-2">
          {doors.map((door, i) => (
            <Reveal key={door.title} delay={i * 0.08} className="h-full">
              <Link
                href={door.href}
                className="group flex h-full flex-col rounded-xl border border-border bg-surface p-6 transition-colors hover:border-border-strong"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-500 text-white">
                  <door.icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="mt-6 flex items-center gap-2 font-display text-2xl font-semibold text-ink">
                  <T k={door.title} />
                  <ArrowRight
                    className="h-5 w-5 text-brand-500 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                    aria-hidden
                  />
                </span>
                <span className="mt-1.5 block text-sm leading-relaxed text-muted"><T k={door.next} /></span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
}
