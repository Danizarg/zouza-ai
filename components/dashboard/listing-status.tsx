import { T } from "@/components/t";
import { Badge } from "@/components/ui/badge";
import type { ListingStatus } from "@/lib/types";

const LABELS: Record<ListingStatus, { text: string; tone: "success" | "neutral" | "danger" | "brand" }> = {
  published: { text: "dashboard.status.live", tone: "success" },
  draft: { text: "draft.badge", tone: "neutral" },
  archived: { text: "dashboard.status.archived", tone: "neutral" },
  pending_review: { text: "verify.status.in_review", tone: "brand" },
  removed: { text: "dashboard.status.removed", tone: "danger" },
};

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const { text, tone } = LABELS[status] ?? LABELS.draft;
  return <Badge tone={tone}><T k={text} /></Badge>;
}

export function RequestStatusBadge({
  status,
}: {
  status: "pending" | "confirmed" | "declined" | "cancelled";
}) {
  const tone = status === "confirmed" ? "success" : status === "pending" ? "neutral" : "danger";
  return <Badge tone={tone}><T k={`dashboard.request.${status}`} /></Badge>;
}
