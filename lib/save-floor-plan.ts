import type { FloorPlanValue } from "@/components/floor-plan/field";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { isMissingColumnError } from "@/lib/listing-draft";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Stores a new plan image if there is one, then the plan, its 3D model and its approval. Null = saved. */
export async function saveFloorPlan(supabase: SupabaseClient, listingId: string, value: FloorPlanValue): Promise<"upload" | "save" | null> {
  let url = value.url;
  if (value.file) {
    const form = new FormData();
    form.append("photo", await shrinkPhoto(value.file));
    form.append("listing", listingId);
    form.append("index", "99");
    const res = await fetch("/api/photos/upload", { method: "POST", body: form, signal: AbortSignal.timeout(60_000) }).catch(() => null);
    url = res?.ok ? ((await res.json()) as { url?: string }).url ?? null : null;
    if (!url) return "upload";
  }
  const { error } = await supabase
    .from("listings")
    .update({ floor_plan_url: url, floor_plan_model: url ? value.model : null, floor_plan_model_status: url && value.model ? value.status : "none" })
    .eq("id", listingId);
  return error && !isMissingColumnError(error) ? "save" : null;
}
