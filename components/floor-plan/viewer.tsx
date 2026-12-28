"use client";

import { useT } from "@/lib/i18n/client";
import { CEILING_M, centre, EYE_M, PLAN_WIDTH, scaleOf, standIn, walk, WALL_M, wallPieces, type FloorPlanModel, type Point } from "@/lib/floor-plan";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Box, Footprints } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type Mode = "overview" | "walk";
const FLOOR: Record<string, string> = { living: "#d9b48f", kitchen: "#c9c2b8", bedroom: "#dcc3a1", bathroom: "#b9cdd3", hall: "#d5c8b6", terrace: "#c2b9a6", storage: "#cfcac2", other: "#d8cdbf" };

interface Controls {
  setMode: (m: Mode) => void;
  goTo: (p: Point) => void;
  hold: (key: string, down: boolean) => void;
}

/**
 * A walk through an approved floor plan: an overview you can turn, and a first-person walk.
 * Walk: drag to look, arrow keys or WASD (or the pad) to move, tap the floor to go there. Walls
 * and windows stop you, doors don't. Built only from the plan; heights are assumed.
 */
export function FloorPlanViewer({ plan, sizeM2, className }: { plan: FloorPlanModel; sizeM2?: number | null; className?: string }) {
  const t = useT();
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls | null>(null);
  const me = useRef<SVGGElement>(null);
  const [mode, setMode] = useState<Mode>("overview");
  /** Survives a rebuild of the scene when the plan is edited. */
  const chosen = useRef<Mode>("overview");
  const [failed, setFailed] = useState(false);
  const scale = useMemo(() => scaleOf(plan, sizeM2), [plan, sizeM2]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    const m = scale.metres;
    const pieces = wallPieces(plan);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f3ece6");
    scene.add(new THREE.HemisphereLight("#ffffff", "#b8a99c", 2.2));
    const sun = new THREE.DirectionalLight("#fff3e4", 1.6);
    sun.position.set(6, 12, 4);
    scene.add(sun);

    const trash: Array<{ dispose: () => void }> = [renderer];
    const keep = <T extends { dispose: () => void }>(x: T): T => {
      trash.push(x);
      return x;
    };
    const wallMat = keep(new THREE.MeshStandardMaterial({ color: "#fbf8f5", roughness: 0.95 }));
    const glassMat = keep(new THREE.MeshStandardMaterial({ color: "#a9d4e6", transparent: true, opacity: 0.35, roughness: 0.1 }));

    const floors: THREE.Mesh[] = [];
    for (const room of plan.rooms) {
      // The shape is drawn in x / -y and laid flat, so plan y runs towards the viewer.
      const shape = new THREE.Shape(room.points.map(([x, y]) => new THREE.Vector2(x * m, -y * m)));
      const mesh = new THREE.Mesh(keep(new THREE.ShapeGeometry(shape)), keep(new THREE.MeshStandardMaterial({ color: FLOOR[room.kind], roughness: 0.9, side: THREE.DoubleSide })));
      mesh.rotation.x = -Math.PI / 2;
      floors.push(mesh);
      scene.add(mesh);
    }
    const walls = new THREE.Group();
    const box = (a: Point, b: Point, bottom: number, top: number, mat: THREE.Material, thickness = WALL_M) => {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) * m;
      const mesh = new THREE.Mesh(keep(new THREE.BoxGeometry(length + thickness, top - bottom, thickness)), mat);
      const c = centre([a, b]);
      mesh.position.set(c[0] * m, (top + bottom) / 2, c[1] * m);
      mesh.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      walls.add(mesh);
    };
    for (const w of pieces) {
      if (w.kind === "wall") box(w.a, w.b, 0, CEILING_M, wallMat);
      if (w.kind === "door") box(w.a, w.b, 2.05, CEILING_M, wallMat);
      if (w.kind === "window") {
        box(w.a, w.b, 0, 0.95, wallMat);
        box(w.a, w.b, 2.1, CEILING_M, wallMat);
        box(w.a, w.b, 0.95, 2.1, glassMat, 0.03);
      }
    }
    scene.add(walls);

    const all = plan.rooms.flatMap((r) => r.points);
    const xs = all.map((p) => p[0]);
    const ys = all.map((p) => p[1]);
    const mid: Point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * m;

    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.maxPolarAngle = Math.PI / 2.15;
    orbit.enablePan = true;
    trash.push(orbit);

    const start = [...plan.rooms].sort((a, b) => (a.kind === "hall" ? -1 : 0) - (b.kind === "hall" ? -1 : 0))[0];
    let at: Point = standIn(start);
    let yaw = 0;
    let pitch = 0;
    let target: Point | null = null;
    let current: Mode = "overview";
    const held = new Set<string>();

    const overview = () => {
      orbit.enabled = true;
      orbit.target.set(mid[0] * m, 0, mid[1] * m);
      orbit.maxDistance = span * 4;
      camera.position.set(mid[0] * m, span * 1.05, mid[1] * m + span * 0.85);
      orbit.update();
    };
    controls.current = {
      setMode: (next) => {
        current = next;
        held.clear();
        target = null;
        if (next === "overview") overview();
        else orbit.enabled = false;
      },
      goTo: (p) => {
        at = p;
        target = null;
      },
      hold: (k, down) => void (down ? held.add(k) : held.delete(k)),
    };
    overview();
    if (chosen.current === "walk") controls.current.setMode("walk");

    // Look around by dragging; a tap on the floor walks there.
    let drag: { x: number; y: number; moved: number } | null = null;
    const canvas = renderer.domElement;
    const down = (e: PointerEvent) => {
      if (current !== "walk") return;
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
    };
    const move = (e: PointerEvent) => {
      if (!drag || current !== "walk") return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
      yaw += dx * 0.005;
      pitch = Math.max(-1.1, Math.min(1.1, pitch + dy * 0.004));
    };
    const up = (e: PointerEvent) => {
      if (drag && drag.moved < 8 && current === "walk") {
        const r = canvas.getBoundingClientRect();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
        const hit = ray.intersectObjects([...floors, walls], true)[0];
        if (hit && floors.includes(hit.object as THREE.Mesh)) target = [hit.point.x / m, hit.point.z / m];
      }
      drag = null;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    canvas.className = "block touch-none";
    canvas.setAttribute("aria-hidden", "true");
    el.prepend(canvas);
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    let frame = 0;
    let last = performance.now();
    let visible = true;
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    seen.observe(el);
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!visible) return;
      if (current === "walk") {
        const f = (held.has("up") ? 1 : 0) - (held.has("down") ? 1 : 0);
        const turn = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
        yaw += turn * 1.8 * dt;
        const pace = (1.6 * dt) / m;
        let step: Point | null = null;
        if (f) {
          target = null;
          step = [Math.sin(yaw) * f * pace, -Math.cos(yaw) * f * pace];
        } else if (target) {
          const d = Math.hypot(target[0] - at[0], target[1] - at[1]);
          if (d < pace * 1.5) target = null;
          else step = [((target[0] - at[0]) / d) * pace, ((target[1] - at[1]) / d) * pace];
        }
        if (step) {
          const next = walk(at, step, pieces, 0.25 / m);
          if (Math.hypot(next[0] - at[0], next[1] - at[1]) < pace * 0.05) target = null;
          at = next;
        }
        camera.position.set(at[0] * m, EYE_M, at[1] * m);
        camera.lookAt(at[0] * m + Math.sin(yaw) * Math.cos(pitch), EYE_M - Math.sin(pitch), at[1] * m - Math.cos(yaw) * Math.cos(pitch));
        me.current?.setAttribute("transform", `translate(${at[0]} ${at[1]}) rotate(${(yaw * 180) / Math.PI})`);
        el.dataset.at = `${Math.round(at[0])},${Math.round(at[1])}`;
      } else orbit.update();
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      seen.disconnect();
      controls.current = null;
      canvas.remove();
      trash.forEach((x) => x.dispose());
    };
  }, [plan, scale.metres]);

  const change = (next: Mode) => {
    setMode(next);
    chosen.current = next;
    controls.current?.setMode(next);
  };
  const KEYS: Record<string, string> = { ArrowUp: "up", w: "up", ArrowDown: "down", s: "down", ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right" };
  const key = (e: React.KeyboardEvent, down: boolean) => {
    const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!k || mode !== "walk" || (e.target as HTMLElement).tagName === "SELECT") return;
    e.preventDefault();
    controls.current?.hold(k, down);
  };
  const pad = (k: string, label: string, icon: React.ReactNode, cell: string) => (
    <button
      type="button"
      aria-label={label}
      className={cn("flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg bg-white/90 text-ink shadow-card select-none active:bg-brand-100", cell)}
      onPointerDown={() => controls.current?.hold(k, true)}
      onPointerUp={() => controls.current?.hold(k, false)}
      onPointerLeave={() => controls.current?.hold(k, false)}
      onPointerCancel={() => controls.current?.hold(k, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {icon}
    </button>
  );

  if (failed) return <p className="rounded-xl border border-border p-6 text-sm text-muted">{t("plan3d.noWebgl")}</p>;
  return (
    <div>
      <div
        ref={host}
        dir="ltr"
        tabIndex={0}
        role="application"
        aria-label={t("plan3d.title")}
        onKeyDown={(e) => key(e, true)}
        onKeyUp={(e) => key(e, false)}
        onBlur={() => Object.values(KEYS).forEach((k) => controls.current?.hold(k, false))}
        className={cn("relative h-[60dvh] min-h-80 overflow-hidden rounded-xl border border-border bg-paper-2", className)}
      >
        <div className="absolute start-3 top-3 flex flex-wrap gap-2">
          {(["overview", "walk"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={mode === v}
              onClick={() => change(v)}
              className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium shadow-card", mode === v ? "bg-brand-500 text-white" : "bg-white text-ink hover:bg-paper-2")}
            >
              {v === "overview" ? <Box className="h-4 w-4" aria-hidden /> : <Footprints className="h-4 w-4" aria-hidden />}
              {t(`plan3d.${v}`)}
            </button>
          ))}
          <select
            aria-label={t("plan3d.goTo")}
            value=""
            onChange={(e) => {
              const room = plan.rooms.find((r) => r.id === e.target.value);
              if (!room) return;
              change("walk");
              controls.current?.goTo(standIn(room));
            }}
            className="min-h-11 cursor-pointer rounded-lg border-0 bg-white px-3 text-sm text-ink shadow-card"
          >
            <option value="">{t("plan3d.goTo")}</option>
            {plan.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name || t(`room.${r.kind}`)}
              </option>
            ))}
          </select>
        </div>
        {mode === "walk" ? (
          <>
            <div className="absolute start-3 bottom-3 grid grid-cols-3 gap-1">
              {pad("up", t("plan3d.forward"), <ArrowUp className="h-5 w-5" aria-hidden />, "col-start-2")}
              {pad("left", t("plan3d.left"), <ArrowLeft className="h-5 w-5" aria-hidden />, "col-start-1 row-start-2")}
              {pad("down", t("plan3d.back"), <ArrowDown className="h-5 w-5" aria-hidden />, "col-start-2 row-start-2")}
              {pad("right", t("plan3d.right"), <ArrowRight className="h-5 w-5" aria-hidden />, "col-start-3 row-start-2")}
            </div>
            <svg viewBox={`0 0 ${PLAN_WIDTH} ${PLAN_WIDTH * plan.aspect}`} className="absolute end-3 bottom-3 w-28 rounded-lg bg-white/90 p-1 shadow-card sm:w-36" aria-hidden>
              {plan.rooms.map((r) => (
                <polygon key={r.id} points={r.points.map((p) => p.join()).join(" ")} fill={FLOOR[r.kind]} stroke="#4a332c" strokeWidth="8" />
              ))}
              <g ref={me}>
                <path d="M0 -46 L26 26 L0 10 L-26 26 Z" fill="#d73817" />
              </g>
            </svg>
          </>
        ) : null}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {t(mode === "walk" ? "plan3d.walkHelp" : "plan3d.overviewHelp")} <strong className="text-ink-2">{t("plan3d.approximate")}</strong>{" "}
        {t(scale.source === "measured" ? "plan3d.scaleMeasured" : scale.source === "area" ? "plan3d.scaleArea" : "plan3d.scaleAssumed", { height: CEILING_M })}
      </p>
    </div>
  );
}
