// Checks which verification documents are deleted, against an in-memory stand-in for Supabase.
// Run: node --experimental-strip-types scripts/check-retention.mjs
import assert from "node:assert/strict";
import { deleteDocumentsOf, deleteOldDocuments, isDue, KEEP_DAYS } from "../lib/verification/retention.ts";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n     ", e.message); } };
const now = Date.parse("2027-03-01T03:00:00Z");
const ago = (days) => new Date(now - days * 24 * 60 * 60_000).toISOString();

/** The parts of the Supabase client the clean-up uses. */
function fake({ docs, checks, files, failRemove = false }) {
  const state = { docs: [...docs], files: new Map(files) };
  const table = (name) => {
    let rows = () => (name === "verification_documents" ? state.docs : checks);
    let deleting = false;
    const q = {
      select: () => q,
      delete: () => ((deleting = true), q),
      lte: (k, v) => { const r = rows; rows = () => r().filter((x) => x[k] <= v); return q; },
      in: (k, v) => { const r = rows; rows = () => r().filter((x) => v.includes(x[k])); return q; },
      order: () => q,
      range: (a, b) => { const r = rows; rows = () => r().slice(a, b + 1); return q; },
      then: (done) => {
        const data = rows();
        if (deleting) state.docs = state.docs.filter((d) => !data.includes(d));
        return Promise.resolve({ data, error: null }).then(done);
      },
    };
    return q;
  };
  const storage = {
    from: (bucket) => {
      assert.equal(bucket, "verification-docs");
      return {
        list: async (folder, { limit, offset }) => {
          const start = folder ? `${folder}/` : "";
          const names = new Map();
          for (const [path, created_at] of state.files) {
            if (!path.startsWith(start)) continue;
            const [name, ...rest] = path.slice(start.length).split("/");
            names.set(name, rest.length ? { id: null, name, created_at: null } : { id: path, name, created_at });
          }
          return { data: [...names.values()].slice(offset, offset + limit), error: null };
        },
        remove: async (paths) => {
          if (failRemove) return { data: null, error: new Error("storage down") };
          for (const p of paths) state.files.delete(p);
          return { data: [], error: null };
        },
      };
    },
  };
  return { state, db: { from: table, storage } };
}

const doc = (id, listing_id, uploaded, kind = "id_document", user = "u1") => ({ id, listing_id, kind, path: `${user}/${listing_id}/${id}.pdf`, uploaded_at: ago(uploaded) });
const verdict = (listing_id, status, decided, kind = "identity") => ({ listing_id, kind, status, decided_at: decided === null ? null : ago(decided) });

await check("the rule, day by day", () => {
  const old = { uploaded_at: ago(90) };
  assert.equal(KEEP_DAYS, 30);
  for (const status of ["passed", "failed", "needs_info"]) {
    assert.equal(isDue(old, { status, decided_at: ago(29.9) }, now), false, status);
    assert.equal(isDue(old, { status, decided_at: ago(30) }, now), true, status);
  }
  for (const status of ["submitted", "in_review"]) assert.equal(isDue(old, { status, decided_at: null }, now), false, status);
  assert.equal(isDue(old, undefined, now), true);
  assert.equal(isDue(old, { status: "expired", decided_at: ago(1) }, now), true);
  assert.equal(isDue({ uploaded_at: ago(5) }, { status: "needs_info", decided_at: ago(40) }, now), false, "a replacement sent after an old decision");
});

await check("deletes the right files and rows, and nothing else", async () => {
  const docs = [
    doc("passed-old", "l1", 60), doc("same-home-registry-waiting", "l1", 60, "land_registry"), doc("passed-new", "l2", 50),
    doc("waiting", "l3", 80), doc("never-sent", "l4", 31), doc("just-uploaded", "l5", 2),
  ];
  const checks = [verdict("l1", "passed", 45), verdict("l1", "submitted", null, "ownership"), verdict("l2", "passed", 10), verdict("l3", "in_review", null)];
  const files = [...docs.map((d) => [d.path, d.uploaded_at]), ["u1/gone/a.pdf", ago(3)], ["u2/gone/b.png", ago(200)], ["u1/l5/half-done.jpg", ago(0.2)]];
  const { db, state } = fake({ docs, checks, files });
  assert.deepEqual(await deleteOldDocuments(db, now), { expired: 2, orphaned: 2 });
  assert.deepEqual(state.docs.map((d) => d.id).sort(), ["just-uploaded", "passed-new", "same-home-registry-waiting", "waiting"]);
  assert.deepEqual([...state.files.keys()].sort(), ["u1/l1/same-home-registry-waiting.pdf", "u1/l2/passed-new.pdf", "u1/l3/waiting.pdf", "u1/l5/half-done.jpg", "u1/l5/just-uploaded.pdf"]);
  assert.deepEqual(await deleteOldDocuments(db, now), { expired: 0, orphaned: 0 });
});

await check("a storage failure keeps the row, so the next night tries again", async () => {
  const docs = [doc("old", "l1", 60)];
  const { db, state } = fake({ docs, checks: [verdict("l1", "failed", 45)], files: [[docs[0].path, docs[0].uploaded_at]], failRemove: true });
  await assert.rejects(deleteOldDocuments(db, now), /storage down/);
  assert.equal(state.docs.length, 1);
});

await check("more documents than one request holds", async () => {
  const docs = Array.from({ length: 2350 }, (_, i) => doc(`d${i}`, `l${i % 300}`, 40));
  const { db, state } = fake({ docs, checks: [], files: docs.map((d) => [d.path, d.uploaded_at]) });
  assert.deepEqual(await deleteOldDocuments(db, now), { expired: 2350, orphaned: 0 });
  assert.equal(state.docs.length + state.files.size, 0);
});

await check("deleting an account removes that person's files only", async () => {
  const { db, state } = fake({ docs: [], checks: [], files: [["u1/l1/a.pdf", ago(0)], ["u1/l2/b.pdf", ago(9)], ["u2/l3/c.pdf", ago(9)]] });
  await deleteDocumentsOf(db, "u1");
  assert.deepEqual([...state.files.keys()], ["u2/l3/c.pdf"]);
});

process.exit(failed ? 1 : 0);
