import { LocalDate, T } from "@/components/t";
import { EmailPreferences } from "@/components/dashboard/email-preferences";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { BlockedPeople } from "@/components/dashboard/blocked-people";
import { DeleteAccount } from "@/components/dashboard/delete-account";
import { DemoOverview } from "@/components/dashboard/demo-overview";
import { EmptyState } from "@/components/dashboard/empty-state";
import { ListingStatusBadge } from "@/components/dashboard/listing-status";
import { RequestActions } from "@/components/dashboard/request-actions";
import { SignOutButton } from "@/components/dashboard/sign-out-button";
import { StatCard } from "@/components/dashboard/stat-card";
import { ListingCard } from "@/components/listing-card";
import { buttonClasses } from "@/components/ui/button";
import { requireViewer } from "@/lib/auth/server";
import {
  getBlockedPeople,
  getConversations,
  getOwnerListings,
  getSavedListings,
  getViewingRequests,
} from "@/lib/dashboard";
import {
  BadgeCheck,
  FileText,
  Heart,
  MessageCircle,
  User as UserIcon,
} from "lucide-react";
import Link from "next/link";

export default async function DashboardPage() {
  const viewer = await requireViewer("/dashboard");
  if (!viewer) return <DemoOverview />;

  const [mine, saved, conversations, requests, blocked] = await Promise.all([
    getOwnerListings(viewer.id),
    getSavedListings(viewer.id),
    getConversations(viewer.id),
    getViewingRequests(viewer.id),
    getBlockedPeople(viewer.id),
  ]);
  // Null before migration 0018, or when nothing was saved yet.
  const { data: emailPreferences } = (await (await getSupabaseServerClient())?.from("email_preferences").select("alerts, locale").eq("user_id", viewer.id).maybeSingle()) ?? { data: null };

  const live = mine.filter((l) => l.status === "published");
  const notLive = mine.filter((l) => l.status !== "published");
  const unread = conversations.reduce((sum, c) => sum + c.unread, 0);
  const firstName = viewer.name.split(/\s+/)[0];

  return (
    <div className="container-page max-w-5xl py-8 md:py-10">
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl"><T k="dashboard.welcomeName" parts={{ name: firstName || <T k="dashboard.there" /> }} /></h1>
      <p className="mt-1 text-sm text-muted">
        <T k="dashboard.happening" />
      </p>

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={UserIcon} label={<T k="dashboard.liveListings" />} value={live.length} />
        <StatCard icon={Heart} label={<T k="dashboard.savedHomes" />} value={saved.length} tone="brand" />
        <StatCard icon={MessageCircle} label={<T k="dashboard.unread" />} value={unread} tone="brand" />
        <StatCard icon={FileText} label={<T k="dashboard.drafts" />} value={notLive.length} />
      </div>

      <section className="mt-12">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink"><T k="dashboard.myListings" /></h2>
          <Link href="/list-with-ai" className={buttonClasses("outline", "sm")}>
            <T k="dashboard.addListing" />
          </Link>
        </div>
        {mine.length === 0 ? (
          <EmptyState
            title={<T k="dashboard.noListings" />}
            body={<T k="dashboard.noListingsBody" />}
            action={{ href: "/list-with-ai", label: <T k="home.listWith" /> }}
          />
        ) : (
          <>
            {live.length > 0 ? (
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {live.map((l) => (
                  <ListingCard key={l.id} listing={l} />
                ))}
              </div>
            ) : null}
            {notLive.length > 0 ? (
              <div className="mt-5 space-y-3">
                {notLive.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border bg-white p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink rtl:text-right" dir="auto">{l.title}</p>
                      <p className="text-xs text-muted">
                        {l.address_area}, {l.city} · <LocalDate iso={l.updated_at} />
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <ListingStatusBadge status={l.status} />
                      <Link href={`/property/${l.id}`} className={buttonClasses("outline", "sm")}>
                        <T k="dashboard.view" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        )}
      </section>

      <section id="saved" className="mt-12 scroll-mt-24">
        <h2 className="font-display text-xl font-semibold text-ink"><T k="dashboard.savedHomes" /></h2>
        {saved.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            <T k="dashboard.nothingSaved" />
          </p>
        ) : (
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {saved.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-12">
        <h2 className="font-display text-xl font-semibold text-ink"><T k="dashboard.requests" /></h2>
        {requests.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            <T k="dashboard.noRequests" />
          </p>
        ) : (
          <div className="mt-5 space-y-3">
            {requests.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-white p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{v.listing_title}</p>
                  <p className="text-xs text-muted">
                    {v.incoming ? <T k="dashboard.asked" parts={{ name: v.requester_name || <T k="dashboard.visitor" /> }} /> : <T k="dashboard.youAsked" />} ·{" "}
                    <T k={v.kind === "viewing" ? "dashboard.kind.viewing" : v.kind === "stay" ? "dashboard.kind.stay" : "dashboard.kind.movein"} />{" "}
                    <LocalDate iso={v.preferred_date} />
                    {v.end_date ? <> – <LocalDate iso={v.end_date} /></> : null}
                  </p>
                </div>
                <RequestActions id={v.id} incoming={v.incoming} status={v.status} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section id="profile" className="mt-12 scroll-mt-24 pb-4">
        <h2 className="font-display text-xl font-semibold text-ink"><T k="dashboard.profile" /></h2>
        <div className="mt-5 flex flex-wrap items-center gap-4 rounded-xl border border-border bg-white p-5">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-900 text-brand-300">
            <UserIcon className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              {viewer.name}
              {viewer.verified ? (
                <BadgeCheck className="h-4 w-4 text-success" aria-hidden />
              ) : null}
            </p>
            <p className="truncate text-xs text-muted">
              {viewer.email ?? <T k="dashboard.noEmail" />} · <T k={`dashboard.role.${viewer.role}`} /> ·{" "}
              <T k="dashboard.memberSince" parts={{ date: <LocalDate iso={viewer.createdAt} /> }} />
            </p>
          </div>
          <SignOutButton />
        </div>
        <EmailPreferences userId={viewer.id} initial={emailPreferences} />
        {blocked.length > 0 ? (
          <div className="mt-6">
            <h3 className="mb-3 text-sm font-semibold text-ink"><T k="dashboard.blocked" /></h3>
            <BlockedPeople viewerId={viewer.id} people={blocked} />
          </div>
        ) : null}
        <div className="mt-6">
          <DeleteAccount />
        </div>
      </section>
    </div>
  );
}
