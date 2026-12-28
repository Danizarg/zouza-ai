// Checks for lib/listing-details.ts. Run: node --experimental-strip-types scripts/check-listing-details.mjs
import assert from "node:assert/strict";
import { detailsColumns, detailsFromRow } from "../lib/listing-draft.ts";
import {
  findGaps,
  mergeConfirmations,
  moveInBreakdown,
  normalizeAmenities,
  orderPhotos,
  publishBlockers,
  rentToOwnSummary,
  suggestCover,
} from "../lib/listing-details.ts";

let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    console.log("FAIL", name, "\n     ", e.message);
  }
}

check("move-in: advance that includes the first month is not counted twice", () => {
  const b = moveInBreakdown({ currency: "EUR", rent: 1000, deposit: 2000, advance_rent_months: 2, advance_includes_first_month: true });
  assert.deepEqual(b.lines.map((l) => [l.key, l.amount]), [["advance_rent", 2000], ["deposit", 2000]]);
  assert.equal(b.total, 4000);
});

check("move-in: advance on top of the first month adds both", () => {
  const b = moveInBreakdown({ currency: "EUR", rent: 1000, deposit: 1000, advance_rent_months: 1, advance_includes_first_month: false });
  assert.deepEqual(b.lines.map((l) => [l.key, l.amount]), [["first_rent", 1000], ["advance_rent", 1000], ["deposit", 1000]]);
  assert.equal(b.total, 3000);
});

check("move-in: no advance means the first month is its own line", () => {
  const b = moveInBreakdown({ currency: "EUR", rent: 850, deposit: 850, advance_rent_months: 0, upfront_charges: [{ label: "Agency fee", amount: 300 }] });
  assert.equal(b.total, 2000);
  assert.equal(b.lines.find((l) => l.key === "charge").label, "Agency fee");
});

check("move-in: utilities and bad charges", () => {
  const b = moveInBreakdown({ currency: "GBP", rent: 1200, utilities_monthly: 100, upfront_charges: [{ label: "", amount: 50 }, { label: "Keys", amount: -5 }] });
  assert.equal(b.total, 1300);
  assert.equal(b.currency, "GBP");
});

check("move-in: missing rent and bad currency are problems, not numbers", () => {
  const b = moveInBreakdown({ currency: "euro", rent: null });
  assert.equal(b.total, 0);
  assert.ok(b.problems.includes("moveIn.problem.rent"));
  assert.ok(b.problems.includes("moveIn.problem.currency"));
});

check("move-in: a rent-to-own option fee is due up front", () => {
  const b = moveInBreakdown({ currency: "EUR", rent: 1000, deposit: 1000, option_fee: 5000 });
  assert.equal(b.total, 7000);
  assert.ok(b.lines.some((l) => l.key === "option_fee"));
});

check("rent-to-own: partial credit and remaining balance", () => {
  const s = rentToOwnSummary(1000, { term_months: 36, purchase_price: 250000, credit: { type: "partial", percent: 25 }, option_fee: 5000, option_fee_credited: true });
  assert.equal(s.monthly_credit, 250);
  assert.equal(s.total_credit, 250 * 36 + 5000);
  assert.equal(s.remaining_balance, 250000 - 14000);
  assert.deepEqual(s.problems, []);
});

check("rent-to-own: full credit, fee not credited", () => {
  const s = rentToOwnSummary(1500, { term_months: 24, purchase_price: 300000, credit: { type: "full" }, option_fee: 3000, option_fee_credited: false });
  assert.equal(s.total_credit, 36000);
  assert.equal(s.remaining_balance, 264000);
});

check("rent-to-own: credit above rent is flagged", () => {
  const s = rentToOwnSummary(1000, { term_months: 12, purchase_price: 100000, credit: { type: "partial", monthly_amount: 1200 } });
  assert.ok(s.problems.includes("rto.problem.creditAboveRent"));
  assert.equal(s.monthly_credit, 1000);
});

check("gaps: a pool mentioned without saying who may use it becomes a question", () => {
  const { questions, amenities } = findGaps({ mode: "buy", amenities: [], free_text: "Lovely flat, communal pool and gardens" });
  assert.ok(amenities.some((a) => a.kind === "pool" && a.access === null));
  assert.ok(questions.some((q) => q.key === "amenity_access:pool"));
  assert.ok(questions.some((q) => q.key === "amenity_access:garden"));
});

check("gaps: German and Spanish amenity words", () => {
  const de = findGaps({ mode: "buy", amenities: [], free_text: "Mit Schwimmbad und Tiefgarage" });
  assert.ok(de.questions.some((q) => q.key === "amenity_access:pool"));
  assert.ok(de.questions.some((q) => q.key === "amenity_access:parking"));
  const es = findGaps({ mode: "buy", amenities: [], free_text: "Piscina comunitaria y plaza de garaje" });
  assert.ok(es.questions.some((q) => q.key === "amenity_access:pool"));
});

check("gaps: rentals must confirm occupancy and rental conditions", () => {
  const { questions } = findGaps({ mode: "rent", amenities: [] });
  assert.deepEqual(questions.map((q) => q.key).sort(), ["max_occupants", "rental_conditions"]);
  const done = findGaps({ mode: "rent", amenities: [], max_occupants: 4, rental_conditions_declared: true });
  assert.equal(done.questions.length, 0);
});

check("gaps: contradictions between the form and the owner's words", () => {
  const { questions } = findGaps({ mode: "buy", amenities: [], bedrooms: 2, furnished: true, size_m2: 80, free_text: "Bright 3 bedroom flat, sold unfurnished, 120 m2" });
  const keys = questions.map((q) => q.key);
  assert.ok(keys.includes("contradiction:bedrooms"));
  assert.ok(keys.includes("contradiction:furnished"));
  assert.ok(keys.includes("contradiction:size"));
});

check("gaps: no question when the text agrees with the form", () => {
  const { questions } = findGaps({ mode: "buy", amenities: [], bedrooms: 3, furnished: true, free_text: "3 bedrooms, fully furnished" });
  assert.equal(questions.length, 0);
});

check("merge: answered questions survive, fixed open ones go", () => {
  const existing = [
    { key: "max_occupants", message: "m", status: "answered", answer: "4", created_at: "x" },
    { key: "amenity_access:pool", message: "m", status: "open", created_at: "x" },
  ];
  const merged = mergeConfirmations(existing, [{ key: "rental_conditions", message: "m", status: "open", created_at: "y" }]);
  assert.deepEqual(merged.map((c) => c.key), ["max_occupants", "rental_conditions"]);
});

check("publish blockers mirror migration 0016", () => {
  const amenities = normalizeAmenities([{ kind: "pool", access: null }, { kind: "nonsense" }]);
  assert.equal(amenities.length, 1);
  const blockers = publishBlockers({ mode: "rent", amenities, confirmations: [{ key: "k", message: "m", status: "answered", created_at: "" }] });
  assert.deepEqual(blockers, ["confirm_max_occupants", "confirm_rental_conditions", "confirm_amenity_access", "confirmations_pending"]);
  assert.deepEqual(
    publishBlockers({ mode: "buy", amenities: normalizeAmenities([{ kind: "pool", access: "shared" }]), confirmations: [] }),
    [],
  );
});

check("gallery: exact category order, others after, stable", () => {
  const photos = ["parking", "other", "kitchen", "bedroom", null, "facade_view", "bathroom", "pool", "living_room", "entrance", "terrace_garden", "complex_area", "bedroom"].map((category, i) => ({ category, i }));
  const ordered = orderPhotos(photos).map((p) => p.category ?? "none");
  assert.deepEqual(ordered, ["facade_view", "entrance", "living_room", "kitchen", "terrace_garden", "bedroom", "bedroom", "complex_area", "pool", "parking", "other", "none", "bathroom"]);
  assert.equal(suggestCover(orderPhotos(photos)), 0);
  assert.equal(suggestCover([{ category: "kitchen" }]), 0);
});

check("an old listing keeps its pool and garage when it is edited", () => {
  const d = detailsFromRow({ pool: true, garage: true, amenities: [{ kind: "parking", access: "private" }] });
  assert.deepEqual(d.amenities.map((a) => [a.kind, a.access]), [["parking", "private"], ["pool", null]]);
  const saved = detailsColumns(d, { mode: "buy", price_monthly: null }, "en");
  assert.ok(saved.pool && saved.garage);
});

console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
