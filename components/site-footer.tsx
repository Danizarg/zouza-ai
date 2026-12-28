"use client";

import { useT } from "@/lib/i18n/client";
import { ZBadge } from "@/components/brand/z-mark";
import Link from "next/link";

/* Row 1: brand + the site's doors. Row 2: legal microtext + the
   intermediary / non-affiliation sentence. Nothing else lives here. */
const SITE_LINKS = [
  { href: "/how-it-works", label: "nav.howItWorks" },
  { href: "/explore", label: "nav.explore" },
  { href: "/pricing", label: "nav.pricing" },
  { href: "/trust", label: "footer.trust" },
  { href: "/about", label: "footer.about" },
  { href: "/contact", label: "nav.contact" },
  { href: "/pro", label: "footer.pro" },
] as const;

const LEGAL_LINKS = [
  { href: "/legal/terms", label: "footer.terms" },
  { href: "/legal/privacy", label: "footer.privacy" },
  { href: "/legal/disclaimer", label: "footer.disclaimer" },
] as const;

/* Every footer link keeps a 44px-tall hit box (touch target) without
   adding visible chrome; the row paddings stay slim. */
const LINK_CLASSES = "inline-flex min-h-11 items-center text-muted transition-colors hover:text-ink";

export function SiteFooter() {
  const t = useT();
  return (
    <footer className="border-t border-border bg-surface">
      <div className="container-page flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex items-center gap-2">
            <ZBadge />
            <span className="text-lg font-semibold tracking-tight text-ink">Zouza</span>
          </span>
          <span className="text-xs text-muted">{t("footer.tagline")}</span>
        </div>
        <nav className="flex flex-wrap gap-x-5 text-sm" aria-label={t("footer.label")}>
          {SITE_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className={LINK_CLASSES}>
              {t(link.label)}
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-border">
        <div className="container-page flex flex-col gap-y-1 py-2 text-xs lg:flex-row lg:items-center lg:justify-between lg:gap-x-8">
          <nav className="flex flex-wrap gap-x-5" aria-label={t("footer.legal")}>
            {LEGAL_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className={LINK_CLASSES}>
                {t(link.label)}
              </Link>
            ))}
          </nav>
          <p className="max-w-3xl pb-2 leading-relaxed text-muted lg:pb-0 lg:text-end">
            {t("footer.notice", { year: new Date().getFullYear() })}
          </p>
        </div>
      </div>
    </footer>
  );
}
