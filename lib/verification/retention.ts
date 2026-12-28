import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Deletes verification documents (ID, registry extract, agency form) once they are no longer
 * needed. The Privacy page promises this: change the number in both places.
 *
 *   - decided (passed, more information needed, refused): 30 days after the decision
 *   - uploaded but never sent for review, or the check expired: 30 days after the upload
 *   - waiting for a reviewer: kept
 *   - a file whose listing or account is gone: at the next run, once it is a day old
 *
 * The check's result, its log and the badge stay; only the files and their rows go.
 */
export const KEEP_DAYS = 30;
const DAY = 24 * 60 * 60_000;
const BUCKET = "verification-docs";
const PAGE = 1000;
/** Ids per request, so the address of a filter never gets too long. */
const CHUNK = 100;

interface Doc {
  id: string;
  listing_id: string;
  kind: string;
  path: string;
  uploaded_at: string;
}
interface Check {
  listing_id: string;
  kind: string;
  status: string;
  decided_at: string | null;
}

const CHECK_FOR: Record<string, string> = { id_document: "identity", land_registry: "ownership", authorization_form: "authorization" };

/** Whether a document has been kept long enough. `check` is the check it belongs to, if there is one. */
export function isDue(doc: Pick<Doc, "uploaded_at">, check: Pick<Check, "status" | "decided_at"> | undefined, now: number): boolean {
  const cutoff = now - KEEP_DAYS * DAY;
  if (Date.parse(doc.uploaded_at) > cutoff) return false;
  if (!check || check.status === "draft" || check.status === "expired") return true;
  if (check.status === "submitted" || check.status === "in_review") return false;
  return check.decided_at !== null && Date.parse(check.decided_at) <= cutoff;
}

const chunks = <T>(list: T[]) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));

/** One level of the bucket. Sub-folders come back with a null id. */
async function entries(db: SupabaseClient, folder: string) {
  const all: Array<{ id: string | null; name: string; created_at: string | null }> = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage.from(BUCKET).list(folder, { limit: PAGE, offset });
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) return all;
  }
}

/** One person's files, kept as `<user id>/<listing id>/<file>`, that were stored before `before`. */
async function filesOf(db: SupabaseClient, userId: string, before: number): Promise<string[]> {
  const files: string[] = [];
  for (const listing of await entries(db, userId)) {
    if (listing.id !== null) continue;
    const folder = `${userId}/${listing.name}`;
    for (const file of await entries(db, folder)) {
      if (file.id !== null && file.created_at && Date.parse(file.created_at) < before) files.push(`${folder}/${file.name}`);
    }
  }
  return files;
}

/** Everything one person uploaded: part of deleting their account. */
export async function deleteDocumentsOf(db: SupabaseClient, userId: string): Promise<void> {
  for (const batch of chunks(await filesOf(db, userId, Infinity))) {
    const { error } = await db.storage.from(BUCKET).remove(batch);
    if (error) throw error;
  }
}

/** `db` must use the server's own key: nobody else may delete evidence of a decided check. */
export async function deleteOldDocuments(db: SupabaseClient, now = Date.now()): Promise<{ expired: number; orphaned: number }> {
  // Nothing is due before its upload is 30 days old, so newer rows aren't read at all.
  const docs: Doc[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("verification_documents")
      .select("id, listing_id, kind, path, uploaded_at")
      .lte("uploaded_at", new Date(now - KEEP_DAYS * DAY).toISOString())
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    docs.push(...((data ?? []) as Doc[]));
    if (!data || data.length < PAGE) break;
  }

  const checks = new Map<string, Check>();
  for (const ids of chunks([...new Set(docs.map((d) => d.listing_id))])) {
    const { data, error } = await db.from("verification_checks").select("listing_id, kind, status, decided_at").in("listing_id", ids);
    if (error) throw error;
    for (const c of (data ?? []) as Check[]) checks.set(`${c.listing_id}|${c.kind}`, c);
  }

  // The file goes first: if a step fails, the row is still there and the next run tries again.
  const due = docs.filter((d) => isDue(d, checks.get(`${d.listing_id}|${CHECK_FOR[d.kind]}`), now));
  for (const batch of chunks(due)) {
    const removed = await db.storage.from(BUCKET).remove(batch.map((d) => d.path));
    if (removed.error) throw removed.error;
    const { error } = await db.from("verification_documents").delete().in("id", batch.map((d) => d.id));
    if (error) throw error;
  }

  // Files nothing refers to: the listing or account was deleted, or an upload was cut off halfway.
  const files: string[] = [];
  for (const user of await entries(db, "")) {
    if (user.id === null) files.push(...(await filesOf(db, user.name, now - DAY)));
  }
  let orphaned = 0;
  for (const batch of chunks(files)) {
    const { data, error } = await db.from("verification_documents").select("path").in("path", batch);
    if (error) throw error;
    const known = new Set((data ?? []).map((d) => d.path as string));
    const loose = batch.filter((path) => !known.has(path));
    if (loose.length === 0) continue;
    const removed = await db.storage.from(BUCKET).remove(loose);
    if (removed.error) throw removed.error;
    orphaned += loose.length;
  }
  return { expired: due.length, orphaned };
}
