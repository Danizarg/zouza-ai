"use client";

import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";
import { useT } from "@/lib/i18n/client";
import { centre, distance, PLAN_WIDTH, ROOM_KINDS, snapCorners, type FloorPlanModel, type PlanOpening, type PlanRoom, type Point, type RoomKind } from "@/lib/floor-plan";
import { cn } from "@/lib/utils";
import { DoorOpen, Plus, RectangleHorizontal, Trash2 } from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState } from "react";

type Handle = { type: "corner"; room: string; index: number } | { type: "room"; room: string } | { type: "opening"; id: string; end: "a" | "b" };

/** A draggable point: mouse, touch, or focus it and use the arrow keys. */
function Grip({ at, label, handle, onBegin, onNudge }: { at: Point; label: string; handle: Handle; onBegin: (e: React.PointerEvent, h: Handle) => void; onNudge: (e: React.KeyboardEvent, h: Handle) => void }) {
  return (
    <circle
      cx={at[0]}
      cy={at[1]}
      r={13}
      strokeWidth={5}
      tabIndex={0}
      role="button"
      aria-label={label}
      className="cursor-grab fill-white stroke-brand-600 focus-visible:fill-brand-500"
      onPointerDown={(e) => onBegin(e, handle)}
      onKeyDown={(e) => onNudge(e, handle)}
    />
  );
}

/**
 * The owner checks and corrects what Zouza read, drawn over their own plan: drag corners or whole
 * rooms, rename, add or remove rooms, doors and windows, and give one real measurement. Arrow keys
 * move the focused corner.
 */
export function FloorPlanEditor({ plan, imageUrl, onChange, suggestion }: { plan: FloorPlanModel; imageUrl: string; onChange: (p: FloorPlanModel) => void; suggestion?: { metres: number; a: Point; b: Point } | null }) {
  const t = useT();
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [selected, setSelected] = useState<string | null>(plan.rooms[0]?.id ?? null);
  const drag = useRef<{ handle: Handle; from: Point; plan: FloorPlanModel } | null>(null);
  const height = PLAN_WIDTH * plan.aspect;
  const room = plan.rooms.find((r) => r.id === selected) ?? null;
  const opening = plan.openings.find((o) => o.id === selected) ?? null;
  const [side, setSide] = useState(0);
  const [length, setLength] = useState("");

  const clamp = (p: Point): Point => [Math.min(PLAN_WIDTH, Math.max(0, p[0])), Math.min(height, Math.max(0, p[1]))];
  function locate(e: React.PointerEvent): Point {
    const r = svg.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * PLAN_WIDTH, ((e.clientY - r.top) / r.height) * height];
  }
  const editRoom = (key: string, patch: Partial<PlanRoom>, base = plan) => onChange({ ...base, rooms: base.rooms.map((r) => (r.id === key ? { ...r, ...patch } : r)) });
  const editOpening = (key: string, patch: Partial<PlanOpening>, base = plan) => onChange({ ...base, openings: base.openings.map((o) => (o.id === key ? { ...o, ...patch } : o)) });

  function apply(handle: Handle, base: FloorPlanModel, d: Point) {
    if (handle.type === "opening") {
      const o = base.openings.find((x) => x.id === handle.id);
      if (o) editOpening(o.id, { [handle.end]: clamp([o[handle.end][0] + d[0], o[handle.end][1] + d[1]]) }, base);
      return;
    }
    const r = base.rooms.find((x) => x.id === handle.room);
    if (!r) return;
    editRoom(r.id, { points: r.points.map((p, i) => (handle.type === "room" || i === handle.index ? clamp([p[0] + d[0], p[1] + d[1]]) : p)) }, base);
  }
  function begin(e: React.PointerEvent, handle: Handle) {
    e.stopPropagation();
    svg.current?.setPointerCapture(e.pointerId);
    drag.current = { handle, from: locate(e), plan };
    setSelected(handle.type === "opening" ? handle.id : handle.room);
  }
  function nudge(e: React.KeyboardEvent, handle: Handle) {
    const by = e.shiftKey ? 10 : 2;
    const d: Record<string, Point> = { ArrowUp: [0, -by], ArrowDown: [0, by], ArrowLeft: [-by, 0], ArrowRight: [by, 0] };
    if (!d[e.key]) return;
    e.preventDefault();
    apply(handle, plan, d[e.key]);
  }

  const newId = (prefix: string, taken: { id: string }[]) => {
    let n = taken.length + 1;
    while (taken.some((x) => x.id === `${prefix}-${n}`)) n += 1;
    return `${prefix}-${n}`;
  };
  function addRoom() {
    const c: Point = [PLAN_WIDTH / 2, height / 2];
    const key = newId("room", plan.rooms);
    onChange({ ...plan, rooms: [...plan.rooms, { id: key, name: "", kind: "other", points: [[c[0] - 100, c[1] - 80], [c[0] + 100, c[1] - 80], [c[0] + 100, c[1] + 80], [c[0] - 100, c[1] + 80]] }] });
    setSelected(key);
  }
  function addOpening(kind: "door" | "window") {
    const base = room ?? plan.rooms[0];
    const [a, b] = [base.points[0], base.points[1]];
    const c = centre([a, b]);
    const len = distance(a, b) || 1;
    const half = Math.min(40, len / 3);
    const u: Point = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const key = newId("opening", plan.openings);
    onChange({ ...plan, openings: [...plan.openings, { id: key, kind, a: [c[0] - u[0] * half, c[1] - u[1] * half], b: [c[0] + u[0] * half, c[1] + u[1] * half] }] });
    setSelected(key);
  }
  const measured = room ? distance(room.points[side % room.points.length], room.points[(side + 1) % room.points.length]) : 0;

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">{t("plan.editHint")}</p>
      <div className="relative overflow-hidden rounded-xl border border-border bg-white" dir="ltr">
        <Image src={imageUrl} alt={t("plan.original")} width={PLAN_WIDTH} height={Math.round(height)} unoptimized className="block h-auto w-full opacity-60" />
        <svg
          ref={svg}
          viewBox={`0 0 ${PLAN_WIDTH} ${height}`}
          className="absolute inset-0 h-full w-full touch-none"
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const p = locate(e);
            apply(d.handle, d.plan, [p[0] - d.from[0], p[1] - d.from[1]]);
          }}
          onPointerUp={() => {
            if (drag.current?.handle.type !== "opening" && drag.current) onChange(snapCorners(plan, 10));
            drag.current = null;
          }}
          onPointerCancel={() => (drag.current = null)}
        >
          {plan.rooms.map((r) => (
            <g key={r.id}>
              <polygon
                points={r.points.map((p) => p.join()).join(" ")}
                className={cn("cursor-move", r.id === selected ? "fill-brand-400/40 stroke-brand-600" : "fill-brand-200/40 stroke-brand-500")}
                strokeWidth={r.id === selected ? 5 : 3}
                onPointerDown={(e) => begin(e, { type: "room", room: r.id })}
              />
              <text x={centre(r.points)[0]} y={centre(r.points)[1]} textAnchor="middle" className="pointer-events-none fill-ink text-[22px] font-semibold">
                {r.name || t(`room.${r.kind}`)}
              </text>
            </g>
          ))}
          {plan.openings.map((o) => (
            <line key={o.id} x1={o.a[0]} y1={o.a[1]} x2={o.b[0]} y2={o.b[1]} strokeWidth={o.id === selected ? 16 : 11} strokeLinecap="round" className={cn("cursor-pointer", o.kind === "door" ? "stroke-accent" : "stroke-sky-500")} onPointerDown={(e) => { e.stopPropagation(); setSelected(o.id); }} />
          ))}
          {room?.points.map((p, i) => (
            <Grip key={i} at={p} label={t("plan.corner", { n: i + 1 })} handle={{ type: "corner", room: room.id, index: i }} onBegin={begin} onNudge={nudge} />
          ))}
          {opening ? <Grip at={opening.a} label={t("plan.end")} handle={{ type: "opening", id: opening.id, end: "a" }} onBegin={begin} onNudge={nudge} /> : null}
          {opening ? <Grip at={opening.b} label={t("plan.end")} handle={{ type: "opening", id: opening.id, end: "b" }} onBegin={begin} onNudge={nudge} /> : null}
        </svg>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addRoom}><Plus className="h-4 w-4" aria-hidden />{t("plan.addRoom")}</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => addOpening("door")}><DoorOpen className="h-4 w-4" aria-hidden />{t("plan.addDoor")}</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => addOpening("window")}><RectangleHorizontal className="h-4 w-4" aria-hidden />{t("plan.addWindow")}</Button>
        {room || opening ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={Boolean(room) && plan.rooms.length === 1}
            onClick={() => {
              onChange({ ...plan, rooms: plan.rooms.filter((r) => r.id !== selected), openings: plan.openings.filter((o) => o.id !== selected) });
              setSelected(null);
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            {t(room ? "plan.removeRoom" : opening?.kind === "door" ? "plan.removeDoor" : "plan.removeWindow")}
          </Button>
        ) : null}
      </div>

      {room ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${id}-name`}>{t("plan.roomName")}</Label>
            <Input id={`${id}-name`} value={room.name} maxLength={60} onChange={(e) => editRoom(room.id, { name: e.target.value })} />
          </div>
          <div>
            <Label htmlFor={`${id}-kind`}>{t("plan.roomKind")}</Label>
            <Select id={`${id}-kind`} value={room.kind} onChange={(e) => editRoom(room.id, { kind: e.target.value as RoomKind })}>
              {ROOM_KINDS.map((k) => (
                <option key={k} value={k}>{t(`room.${k}`)}</option>
              ))}
            </Select>
          </div>
        </div>
      ) : null}

      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium text-ink">{t("plan.measure")}</legend>
        <p className="text-sm text-muted">{t(plan.metres_per_unit ? "plan.measured" : "plan.measureHint")}</p>
        {suggestion && !plan.metres_per_unit ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-paper-2 p-3 text-sm">
            <span>{t("plan.suggestion", { metres: suggestion.metres })}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...plan, metres_per_unit: suggestion.metres / distance(suggestion.a, suggestion.b) })}>{t("plan.suggestionUse")}</Button>
          </div>
        ) : null}
        {room ? (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <Label htmlFor={`${id}-side`}>{t("plan.side", { room: room.name || t(`room.${room.kind}`) })}</Label>
              <Select id={`${id}-side`} value={side % room.points.length} onChange={(e) => setSide(Number(e.target.value))} className="w-40">
                {room.points.map((_, i) => (
                  <option key={i} value={i}>{t("plan.sideN", { a: i + 1, b: ((i + 1) % room.points.length) + 1 })}</option>
                ))}
              </Select>
            </div>
            <div className="w-32">
              <Label htmlFor={`${id}-len`}>{t("plan.metres")}</Label>
              <Input id={`${id}-len`} inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)} />
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={!(Number(length.replace(",", ".")) > 0.3) || measured < 5}
              onClick={() => onChange({ ...plan, metres_per_unit: Number(length.replace(",", ".")) / measured })}
            >
              {t("plan.setScale")}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </div>
  );
}
