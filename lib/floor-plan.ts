/**
 * A floor plan as Zouza understands it, and the geometry the 3D view is built from. Pure, no
 * imports. Units are plan units: the uploaded image is 1000 wide, x to the right, y down.
 *
 * Everything read from the image is a draft until the owner approves it. Real size is only known
 * when the owner gives one measurement; without it the model is labelled approximate.
 */
export type Point = [number, number];

export const ROOM_KINDS = ["living", "kitchen", "bedroom", "bathroom", "hall", "terrace", "storage", "other"] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

export interface PlanRoom {
  id: string;
  name: string;
  kind: RoomKind;
  /** Corners in order, at least three. */
  points: Point[];
}

export interface PlanOpening {
  id: string;
  kind: "door" | "window";
  a: Point;
  b: Point;
}

export interface FloorPlanModel {
  version: 1;
  /** Image height divided by its width. */
  aspect: number;
  rooms: PlanRoom[];
  openings: PlanOpening[];
  /** Metres per plan unit, from the owner's measurement. null = size not known. */
  metres_per_unit: number | null;
}

export const PLAN_WIDTH = 1000;
/** Not on a floor plan, so always an assumption, and the viewer says so. */
export const CEILING_M = 2.6;
export const WALL_M = 0.12;
export const EYE_M = 1.6;

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const asPoint = (v: unknown, maxY: number): Point | null =>
  Array.isArray(v) && isNum(v[0]) && isNum(v[1]) ? [Math.min(PLAN_WIDTH, Math.max(0, v[0])), Math.min(maxY, Math.max(0, v[1]))] : null;

export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Shoelace area in plan units squared. */
export function area(points: Point[]): number {
  return Math.abs(points.reduce((sum, p, i) => sum + p[0] * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * p[1], 0)) / 2;
}

export function centre(points: Point[]): Point {
  const n = points.length || 1;
  return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
}

/** Whatever came from the database or a model, as a usable plan, or null. */
export function normalizePlan(input: unknown): FloorPlanModel | null {
  const raw = input as Partial<FloorPlanModel> | null;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.rooms)) return null;
  const aspect = isNum(raw.aspect) && raw.aspect > 0.1 && raw.aspect < 10 ? raw.aspect : 1;
  const maxY = PLAN_WIDTH * aspect;
  const rooms: PlanRoom[] = [];
  raw.rooms.slice(0, 40).forEach((r, i) => {
    const points = (Array.isArray(r?.points) ? r.points : []).slice(0, 24).map((p) => asPoint(p, maxY)).filter((p): p is Point => p !== null);
    if (points.length < 3 || area(points) < 400) return;
    rooms.push({
      id: typeof r.id === "string" && r.id ? r.id.slice(0, 40) : `room-${i + 1}`,
      name: typeof r.name === "string" ? r.name.slice(0, 60) : "",
      kind: ROOM_KINDS.find((k) => k === r.kind) ?? "other",
      points,
    });
  });
  if (rooms.length === 0) return null;
  const openings: PlanOpening[] = [];
  (Array.isArray(raw.openings) ? raw.openings : []).slice(0, 80).forEach((o, i) => {
    const a = asPoint(o?.a, maxY);
    const b = asPoint(o?.b, maxY);
    if (a && b && distance(a, b) > 4) openings.push({ id: typeof o.id === "string" && o.id ? o.id.slice(0, 40) : `opening-${i + 1}`, kind: o.kind === "window" ? "window" : "door", a, b });
  });
  return {
    version: 1,
    aspect,
    rooms,
    openings,
    metres_per_unit: isNum(raw.metres_per_unit) && raw.metres_per_unit > 0.0005 && raw.metres_per_unit < 0.5 ? raw.metres_per_unit : null,
  };
}

/** Pulls corners that nearly touch onto the same point, so neighbouring rooms share walls. */
export function snapCorners(plan: FloorPlanModel, tolerance = 14): FloorPlanModel {
  const anchors: Point[] = [];
  const snap = (p: Point): Point => {
    const near = anchors.find((a) => distance(a, p) <= tolerance);
    if (near) return near;
    // Line up with an existing corner on one axis: plans are mostly right angles.
    const x = anchors.find((a) => Math.abs(a[0] - p[0]) <= tolerance / 2)?.[0] ?? p[0];
    const y = anchors.find((a) => Math.abs(a[1] - p[1]) <= tolerance / 2)?.[1] ?? p[1];
    const made: Point = [x, y];
    anchors.push(made);
    return made;
  };
  const rooms = plan.rooms
    .map((r) => ({ ...r, points: r.points.map(snap).filter((p, i, all) => distance(p, all[(i + all.length - 1) % all.length]) > 1) }))
    .filter((r) => r.points.length >= 3);
  return rooms.length > 0 ? { ...plan, rooms } : plan;
}

/** The scale for the 3D view: measured, else from the stated floor area, else a plain guess. */
export function scaleOf(plan: FloorPlanModel, sizeM2?: number | null): { metres: number; source: "measured" | "area" | "assumed" } {
  if (plan.metres_per_unit) return { metres: plan.metres_per_unit, source: "measured" };
  const total = plan.rooms.reduce((s, r) => s + area(r.points), 0);
  if (sizeM2 && sizeM2 > 5 && total > 0) return { metres: Math.sqrt(sizeM2 / total), source: "area" };
  return { metres: 12 / PLAN_WIDTH, source: "assumed" };
}

export interface WallPiece {
  a: Point;
  b: Point;
  /** wall: full height. window: solid below the sill and above the head. door: solid above only. */
  kind: "wall" | "window" | "door";
}

interface Edge {
  a: Point;
  b: Point;
}

/** Room outlines as walls, a wall shared by two rooms counted once. */
function uniqueEdges(rooms: PlanRoom[]): Edge[] {
  const out: Edge[] = [];
  for (const room of rooms) {
    room.points.forEach((a, i) => {
      const b = room.points[(i + 1) % room.points.length];
      if (distance(a, b) < 2) return;
      // The parts of this edge that an earlier wall on the same line doesn't cover already.
      let parts: [number, number][] = [[0, 1]];
      for (const w of out) {
        const from = project(w.a, a, b);
        const to = project(w.b, a, b);
        if (from.off > 6 || to.off > 6) continue;
        const lo = Math.min(from.t, to.t);
        const hi = Math.max(from.t, to.t);
        parts = parts.flatMap(([s, e]): [number, number][] => (hi <= s || lo >= e ? [[s, e]] : [[s, Math.min(e, lo)], [Math.max(s, hi), e]]));
      }
      for (const [s, e] of parts) {
        if ((e - s) * distance(a, b) > 6) out.push({ a: along(a, b, s), b: along(a, b, e) });
      }
    });
  }
  return out;
}

const along = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Where p falls along a-b (0 to 1) and how far it is from that line. */
function project(p: Point, a: Point, b: Point): { t: number; off: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy || 1;
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  return { t, off: Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / Math.sqrt(len2) };
}

/** Walls split at their doors and windows. */
export function wallPieces(plan: FloorPlanModel): WallPiece[] {
  const pieces: WallPiece[] = [];
  for (const { a, b } of uniqueEdges(plan.rooms)) {
    const cuts = plan.openings
      .map((o) => ({ kind: o.kind, from: project(o.a, a, b), to: project(o.b, a, b) }))
      .filter((o) => o.from.off < 18 && o.to.off < 18)
      .map((o) => ({ kind: o.kind, s: Math.max(0, Math.min(o.from.t, o.to.t)), e: Math.min(1, Math.max(o.from.t, o.to.t)) }))
      .filter((o) => (o.e - o.s) * distance(a, b) > 4)
      .sort((x, y) => x.s - y.s);
    let at = 0;
    for (const c of cuts) {
      if (c.e <= at) continue;
      if (c.s > at) pieces.push({ a: along(a, b, at), b: along(a, b, c.s), kind: "wall" });
      pieces.push({ a: along(a, b, Math.max(at, c.s)), b: along(a, b, c.e), kind: c.kind });
      at = c.e;
    }
    if (at < 1) pieces.push({ a: along(a, b, at), b, kind: "wall" });
  }
  return pieces;
}

function toSegment(p: Point, a: Point, b: Point): number {
  const { t } = project(p, a, b);
  return distance(p, along(a, b, Math.min(1, Math.max(0, t))));
}

export function insideRoom(p: Point, points: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** One step of the walk: slides along walls and only goes through doors. `radius` in plan units. */
export function walk(from: Point, step: Point, pieces: WallPiece[], radius: number): Point {
  const solid = pieces.filter((w) => w.kind !== "door");
  const blocked = (p: Point) => solid.some((w) => toSegment(p, w.a, w.b) < radius);
  // Small sub-steps, so a long frame can't jump through a wall.
  const n = Math.max(1, Math.ceil(Math.hypot(step[0], step[1]) / (radius / 2)));
  let at = from;
  for (let i = 0; i < n; i++) {
    const d: Point = [step[0] / n, step[1] / n];
    const tries: Point[] = [[at[0] + d[0], at[1] + d[1]], [at[0] + d[0], at[1]], [at[0], at[1] + d[1]]];
    const next = tries.find((p) => !blocked(p));
    if (!next) break;
    at = next;
  }
  return at;
}

/** A standing point in a room that isn't inside a wall, for "go to the kitchen". */
export function standIn(room: PlanRoom): Point {
  const c = centre(room.points);
  if (insideRoom(c, room.points)) return c;
  // L-shaped rooms: the middle of the largest corner triangle that lies inside.
  const mids = room.points.map((p, i) => centre([p, room.points[(i + 1) % room.points.length], room.points[(i + 2) % room.points.length]]));
  return mids.find((m) => insideRoom(m, room.points)) ?? c;
}
