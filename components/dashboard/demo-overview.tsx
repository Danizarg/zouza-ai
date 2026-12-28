"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { ListingCard } from "@/components/listing-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { getSavedIds } from "@/components/save-button";
import { listLocalListings } from "@/lib/local-listings";
import { MOCK_CONVERSATIONS, MOCK_LISTINGS, MOCK_VIEWING_REQUESTS } from "@/lib/mock-data";
import { useClientSnapshot } from "@/lib/use-client-snapshot";
import { formatDate } from "@/lib/utils";
import {
  BadgeCheck,
  Heart,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import Link from "next/link";

/** The dashboard in mock mode (no Supabase): demo data plus whatever this browser published. */
export function DemoOverview() {
  const t = useT();
  const locale = useLocale();
  const savedListings = useClientSnapshot(() => {
    const savedIds = getSavedIds();
    return MOCK_LISTINGS.filter((l) => savedIds.includes(l.id));
  }, []);
  const drafts = useClientSnapshot(() => listLocalListings(), []);

  const myListings = MOCK_LISTINGS.slice(0, 2);
  const unreadMessages = MOCK_CONVERSATIONS.reduce((sum, c) => sum + c.unread, 0);

  return (
    <div className="container-page max-w-5xl py-8 md:py-10">
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl">{t("dashboard.welcome")}</h1>
      <p className="mt-1 text-sm text-muted">{t("dashboard.happening")}</p>

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={UserIcon} label={t("dashboard.activeListings")} value={myListings.length} />
        <StatCard icon={Heart} label={t("dashboard.savedHomes")} value={savedListings.length} tone="brand" />
        <StatCard icon={MessageCircle} label={t("dashboard.unread")} value={unreadMessages} tone="brand" />
        <StatCard icon={Sparkles} label={t("dashboard.aiDrafts")} value={drafts.length} />
      </div>

      <section className="mt-12">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.myListings")}</h2>
          <Link href="/list-with-ai" className={buttonClasses("outline", "sm")}>
            {t("dashboard.addListing")}
          </Link>
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {myListings.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      </section>

      {drafts.length > 0 ? (
        <section className="mt-12">
          <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.aiGenerated")}</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {drafts.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      ) : null}

      <section id="saved" className="mt-12 scroll-mt-24">
        <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.savedHomes")}</h2>
        {savedListings.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            {t("dashboard.nothingSaved")}
          </p>
        ) : (
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {savedListings.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-12">
        <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.requests")}</h2>
        <div className="mt-5 space-y-3">
          {MOCK_VIEWING_REQUESTS.map((v) => (
            <div key={v.id} className="flex items-center justify-between rounded-xl border border-border bg-white p-4">
              <div>
                <p className="text-sm font-semibold text-ink">{v.listing_title}</p>
                <p className="text-xs text-muted">{v.requester_name} · {t("dashboard.preferred", { date: formatDate(v.preferred_date, locale) })}</p>
              </div>
              <Badge tone={v.status === "confirmed" ? "success" : v.status === "pending" ? "neutral" : "danger"}>
                {t(`dashboard.request.${v.status}`)}
              </Badge>
            </div>
          ))}
        </div>
      </section>

      <section id="verification" className="mt-12 scroll-mt-24">
        <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.verificationStatus")}</h2>
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-border bg-white p-4">
          <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden />
          <div>
            <p className="text-sm font-medium text-ink">{t("dashboard.identityNot")}</p>
            <p className="text-xs text-muted">{t("dashboard.identityHint")}</p>
          </div>
          <Link href="/trust" className={buttonClasses("outline", "sm", "ms-auto")}>
            {t("dashboard.learnMore")}
          </Link>
        </div>
      </section>

      <section id="profile" className="mt-12 scroll-mt-24 pb-4">
        <h2 className="font-display text-xl font-semibold text-ink">{t("dashboard.profile")}</h2>
        <div className="mt-5 flex items-center gap-4 rounded-xl border border-border bg-white p-5">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-900 text-brand-300">
            <UserIcon className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              {t("dashboard.demoAccount")} <BadgeCheck className="h-4 w-4 text-faint" aria-hidden />
            </p>
            <p className="text-xs text-muted">{t("dashboard.demoConnect")}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
