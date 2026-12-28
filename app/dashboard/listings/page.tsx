import { LocalDate, T } from "@/components/t";
import { DemoListings } from "@/components/dashboard/demo-listings";
import { EmptyState } from "@/components/dashboard/empty-state";
import { ListingActions } from "@/components/dashboard/listing-actions";
import { ListingStatusBadge } from "@/components/dashboard/listing-status";
import { RequestActions } from "@/components/dashboard/request-actions";
import { StatCard } from "@/components/dashboard/stat-card";
import { ListingCard } from "@/components/listing-card";
import { buttonClasses } from "@/components/ui/button";
import { requireViewer } from "@/lib/auth/server";
import { getConversations, getOwnerListings, getViewingRequests } from "@/lib/dashboard";
import { CalendarCheck, FileText, Home, MessageCircle, Plus } from "lucide-react";
import Link from "next/link";

export default async function DashboardListingsPage() {
  const viewer = await requireViewer("/dashboard/listings");
  if (!viewer) return <DemoListings />;

  const [mine, conversations, requests] = await Promise.all([
    getOwnerListings(viewer.id),
    getConversations(viewer.id),
    getViewingRequests(viewer.id),
  ]);

  const live = mine.filter((l) => l.status === "published");
  const notLive = mine.filter((l) => l.status !== "published");
  const enquiries = conversations.filter((c) => c.counterpart_role === "seeker").length;
  const incoming = requests.filter((r) => r.incoming);
  const pending = incoming.filter((r) => r.status === "pending").length;

  return (
    <div className="container-page max-w-5xl py-8 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink sm:text-3xl"><T k="dashboard.myListings" /></h1>
          <p className="mt-1 text-sm text-muted">
            <T k="dashboard.listedIntro" />
          </p>
        </div>
        <Link href="/list-with-ai" className={buttonClasses("primary", "md")}>
          <Plus className="h-4 w-4" aria-hidden />
          <T k="dashboard.addNew" />
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Home} label={<T k="dashboard.liveListings" />} value={live.length} />
        <StatCard icon={FileText} label={<T k="dashboard.drafts" />} value={notLive.length} />
        <StatCard icon={MessageCircle} label={<T k="dashboard.enquiries" />} value={enquiries} tone="brand" />
        <StatCard icon={CalendarCheck} label={<T k="dashboard.toAnswer" />} value={pending} tone="brand" />
      </div>

      <section className="mt-12">
        <h2 className="font-display text-xl font-semibold text-ink"><T k="dashboard.liveListings" /></h2>
        {live.length === 0 ? (
          <EmptyState
            title={<T k={mine.length === 0 ? "dashboard.nothingListed" : "dashboard.nothingLive"} />}
            body={<T k="dashboard.listingFree" />}
            action={{ href: "/list-with-ai", label: <T k="home.listWith" /> }}
          />
        ) : (
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {live.map((l) => (
              <div key={l.id} className="flex flex-col gap-2">
                <ListingCard listing={l} />
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/dashboard/listings/${l.id}`} className={buttonClasses("outline", "sm")}>
                    <T k="common.edit" />
                  </Link>
                  <ListingActions id={l.id} ownerId={viewer.id} status={l.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {notLive.length > 0 ? (
        <section className="mt-12">
          <h2 className="font-display text-xl font-semibold text-ink"><T k="dashboard.draftsArchived" /></h2>
          <div className="mt-5 space-y-3">
            {notLive.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-white p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink rtl:text-right" dir="auto">{l.title}</p>
                  <p className="text-xs text-muted">
                    {l.address_area}, {l.city} · <T k="dashboard.updated" parts={{ date: <LocalDate iso={l.updated_at} /> }} />
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <ListingStatusBadge status={l.status} />
                  <Link href={`/dashboard/listings/${l.id}`} className={buttonClasses("primary", "sm")}>
                    <T k="common.edit" />
                  </Link>
                  <Link href={`/property/${l.id}`} className={buttonClasses("outline", "sm")}>
                    <T k="dashboard.view" />
                  </Link>
                  <ListingActions id={l.id} ownerId={viewer.id} status={l.status} />
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-12">
        <h2 className="font-display text-xl font-semibold text-ink"><T k="dashboard.requests" /></h2>
        {incoming.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            <T k="dashboard.noIncoming" />
          </p>
        ) : (
          <div className="mt-5 space-y-3">
            {incoming.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-white p-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{v.requester_name || <T k="dashboard.visitor" />}</p>
                  <p className="truncate text-xs text-muted">
                    {v.listing_title} · <LocalDate iso={v.preferred_date} />
                    {v.end_date ? <> – <LocalDate iso={v.end_date} /></> : null}
                    {v.note ? ` · "${v.note}"` : ""}
                  </p>
                </div>
                <RequestActions id={v.id} incoming status={v.status} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
