"use client";

import { useT } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

export function BlockedPeople({
  viewerId,
  people,
}: {
  viewerId: string;
  people: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const t = useT();

  async function unblock(id: string) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.from("blocks").delete().eq("blocker_id", viewerId).eq("blocked_id", id);
    router.refresh();
  }

  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-white">
      {people.map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-4 p-4">
          <span className="text-sm text-ink">{p.name}</span>
          <Button size="sm" variant="outline" onClick={() => unblock(p.id)}>
            {t("dashboard.unblock")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
