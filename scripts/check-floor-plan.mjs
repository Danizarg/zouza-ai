// Checks for lib/floor-plan.ts. Run: node --experimental-strip-types scripts/check-floor-plan.mjs
import assert from "node:assert/strict";
import { area, distance, normalizePlan, scaleOf, snapCorners, standIn, insideRoom, walk, wallPieces } from "../lib/floor-plan.ts";

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n     ", e.message); } };
// Two rooms side by side, sharing the wall x=500, with a door in it and a window on the left.
const two = () => normalizePlan({ aspect: 0.5, rooms: [
  { id: "a", name: "Living", kind: "living", points: [[100, 100], [500, 100], [500, 400], [100, 400]] },
  { id: "b", name: "Bedroom", kind: "bedroom", points: [[508, 104], [900, 100], [900, 400], [505, 396]] },
], openings: [{ kind: "door", a: [500, 200], b: [500, 260] }, { kind: "window", a: [100, 200], b: [100, 300] }] });

check("nonsense is refused, points are kept inside the image", () => {
  assert.equal(normalizePlan(null), null);
  assert.equal(normalizePlan({ rooms: [{ points: [[1, 1], [2, 2]] }] }), null);
  const p = normalizePlan({ aspect: 0.5, rooms: [{ points: [[-50, 0], [2000, 0], [500, 9000]] }] });
  assert.deepEqual(p.rooms[0].points, [[0, 0], [1000, 0], [500, 500]]);
  assert.equal(p.rooms[0].kind, "other");
});
check("nearly touching corners join, so the shared wall is one wall", () => {
  const pieces = wallPieces(snapCorners(two()));
  const shared = pieces.filter((w) => Math.abs(w.a[0] - 500) < 1 && Math.abs(w.b[0] - 500) < 1);
  assert.deepEqual(shared.map((w) => w.kind), ["wall", "door", "wall"]);
  const total = pieces.reduce((s, w) => s + distance(w.a, w.b), 0);
  assert.ok(Math.abs(total - (400 * 4 + 300 * 3)) < 5, String(total));
});
check("a partly shared wall keeps only its uncovered part", () => {
  const p = normalizePlan({ aspect: 1, rooms: [
    { points: [[0, 0], [400, 0], [400, 400], [0, 400]] }, { points: [[400, 200], [700, 200], [700, 600], [400, 600]] } ] });
  const onLine = wallPieces(p).filter((w) => w.a[0] === 400 && w.b[0] === 400).reduce((s, w) => s + distance(w.a, w.b), 0);
  assert.ok(Math.abs(onLine - 600) < 1, String(onLine));
});
check("the walk goes through doors, not walls or windows", () => {
  const pieces = wallPieces(snapCorners(two()));
  assert.ok(walk([400, 230], [250, 0], pieces, 15)[0] > 600);
  const stopped = walk([400, 350], [250, 0], pieces, 15);
  assert.ok(stopped[0] < 486 && stopped[0] > 470, String(stopped));
  assert.ok(walk([200, 250], [-400, 0], pieces, 15)[0] >= 114);
  assert.ok(walk([400, 350], [250, -60], pieces, 15)[1] < 320, "slides along the wall");
});
check("scale: measured, then floor area, then an assumption that says so", () => {
  const p = two();
  assert.equal(scaleOf(p).source, "assumed");
  const byArea = scaleOf(p, 80);
  assert.equal(byArea.source, "area");
  assert.ok(Math.abs(p.rooms.reduce((s, r) => s + area(r.points), 0) * byArea.metres ** 2 - 80) < 0.01);
  assert.deepEqual(scaleOf({ ...p, metres_per_unit: 0.01 }, 80), { metres: 0.01, source: "measured" });
});
check("standing point is inside an L-shaped room", () => {
  const l = { id: "l", name: "", kind: "other", points: [[0, 0], [600, 0], [600, 80], [80, 80], [80, 600], [0, 600]] };
  assert.ok(insideRoom(standIn(l), l.points));
});
console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
