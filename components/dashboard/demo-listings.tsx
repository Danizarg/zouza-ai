"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { ListingCard } from "@/components/listing-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { listLocalListings } from "@/lib/local-listings";
import { MOCK_LISTINGS, MOCK_VIEWING_REQUESTS } from "@/lib/mock-data";
import { useClientSnapshot } from "@/lib/use-client-snapshot";
import { formatDate } from "@/lib/utils";
import {
  Eye,
  MessageCircle,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";

const performance = [
  { listing: MOCK_LISTINGS[0], views: 342, enquiries: 12, aiAnswered: 27 },
  { listing: MOCK_LISTINGS[1], views: 198, enquiries: 6, aiAnswered: 14 },
];

/** "My listings" in mock mode (no Supabase): demo performance figures plus local drafts. */
export function DemoListings() {
  const t = useT();
  const locale = useLocale();
  const drafts = useClientSnapshot(() => listLocalListings(), []);

  const published = MOCK_LISTINGS.slice(0, 2);
  const totalViews = performance.reduce((s, p) => s + p.views, 0);
  const totalEnquiries = performance.reduce((s, p) => s + p.enquiries, 0);
  const totalAiAnswered = performance.reduce((s, p) => s + p.aiAnswered, 0);

  return (
    <div className="container-page max-w-5xl py-8 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink sm:text-3xl">{t("dashboard.myListings")}</h1>
          <p className="mt-1 text-sm text-muted">{t("dashboard.demoPerformanceIntro")}</p>
        </div>
        <Link href="/list-with-ai" className={buttonClasses("primary", "md")}>
          <Plus className="h-4 w-4" aria-hidden />
          {t("dashboard.addNew")}
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Eye} label={t("dashboard.totalViews")} value={totalViews} />
        <StatCard icon={MessageCircle} label={t("dashboard.enquiries")} value={totalEnquiries} tone="brand" />
        <StatCard icon={Sparkles} label={t("dashboard.aiAnsweredTotal")} value={totalAiAnswered} tone="brand" />
        <StatCard icon={ShieldCheck} label={t("dashboard.verificationTasks")} value={2} />
      </div>

      <section className="mt-12">
        <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.performance")}</h2>
        <div className="mt-5 space-y-3">
          {performance.map((p) => (
            <div key={p.listing.id} className="flex flex-col gap-4 rounded-xl border border-border bg-white p-4 sm:flex-row sm:items-center">
              <p className="flex-1 text-sm font-medium text-ink rtl:text-right" dir="auto">{p.listing.title}</p>
              <div className="flex gap-6 text-sm text-muted">
                <span>{t("dashboard.views", { n: p.views })}</span>
                <span>{t("dashboard.enquiriesCount", { n: p.enquiries })}</span>
                <span>{t("dashboard.aiAnswers", { n: p.aiAnswered })}</span>
              </div>
              <Link href={`/property/${p.listing.id}`} className={buttonClasses("outline", "sm")}>
                {t("listing.view")}
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.requests")}</h2>
        <div className="mt-5 space-y-3">
          {MOCK_VIEWING_REQUESTS.map((v) => (
            <div key={v.id} className="flex items-center justify-between rounded-xl border border-border bg-white p-4">
              <div>
                <p className="text-sm font-semibold text-ink">{v.requester_name}</p>
                <p className="text-xs text-muted">
                  {v.listing_title} · {t("dashboard.preferred", { date: formatDate(v.preferred_date, locale) })}
                  {v.note ? ` · "${v.note}"` : ""}
                </p>
              </div>
              <Badge tone={v.status === "confirmed" ? "success" : v.status === "pending" ? "neutral" : "danger"}>
                {t(`dashboard.request.${v.status}`)}
              </Badge>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.verificationTasks")}</h2>
        <div className="mt-5 space-y-3">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-white p-4">
            <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden />
            <p className="flex-1 text-sm text-ink-2">{t("dashboard.taskIdentity")}</p>
            <Link href="/trust" className={buttonClasses("outline", "sm")}>{t("dashboard.start")}</Link>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-border bg-white p-4">
            <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden />
            <p className="flex-1 text-sm text-ink-2">{t("dashboard.taskOwnership", { title: published[0]?.title ?? "" })}</p>
            <Link href="/trust" className={buttonClasses("outline", "sm")}>{t("dashboard.start")}</Link>
          </div>
        </div>
      </section>

      {drafts.length > 0 ? (
        <section className="mt-12">
          <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.aiDrafts")}</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {drafts.map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        </section>
      ) : null}

      <section className="mt-12 pb-4">
        <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.published")}</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {published.map((l) => <ListingCard key={l.id} listing={l} />)}
        </div>
      </section>
    </div>
  );
}
