import { T } from "@/components/t";
import { Thread, type ThreadMessage } from "@/components/messages/thread";
import { requireViewer } from "@/lib/auth/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const metadata: Metadata = { title: "Conversation" };

interface Row {
  id: string;
  listing_id: string;
  seeker_id: string;
  owner_id: string;
  listing: { title: string } | null;
  seeker: { full_name: string } | null;
  owner: { full_name: string } | null;
  messages: ThreadMessage[];
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer(`/dashboard/messages/${id}`);
  const supabase = await getSupabaseServerClient();
  if (!viewer || !supabase) redirect("/dashboard/messages");

  // Row rules return the thread only to its two participants, and not once either has blocked.
  const { data } = await supabase
    .from("conversations")
    .select(
      `id, listing_id, seeker_id, owner_id,
       listing:listings(title),
       seeker:profiles!conversations_seeker_id_fkey(full_name),
       owner:profiles!conversations_owner_id_fkey(full_name),
       messages(id, sender_id, body, created_at)`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "messages", ascending: true })
    .maybeSingle();
  if (!data) notFound();

  const c = data as unknown as Row;
  const iAmOwner = c.owner_id === viewer.id;
  const counterpart = {
    id: iAmOwner ? c.seeker_id : c.owner_id,
    name: (iAmOwner ? c.seeker?.full_name : c.owner?.full_name) || "Zouza user",
  };

  return (
    <div className="container-page max-w-3xl py-8 md:py-10">
      <Link href="/dashboard/messages" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
        <T k="messages.back" />
      </Link>
      <h1 className="mt-2 text-2xl font-semibold text-ink">{counterpart.name === "Zouza user" ? <T k="messages.zouzaUser" /> : counterpart.name}</h1>
      <Link href={`/property/${c.listing_id}`} className="text-sm text-muted hover:text-ink">
        {c.listing?.title ?? <T k="messages.listing" />}
      </Link>
      <Thread conversationId={c.id} viewerId={viewer.id} counterpart={counterpart} messages={c.messages} />
    </div>
  );
}
