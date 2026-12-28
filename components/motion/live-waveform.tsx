"use client";

import { useEffect, useRef } from "react";

const BARS = 9;
/** Low voice frequencies carry the most energy: put them in the middle and mirror outwards. */
const ORDER = [4, 3, 2, 1, 0, 1, 2, 3, 4];

/**
 * Bars driven by the microphone's real input level. Writes styles directly each frame instead of
 * re-rendering. With reduced motion the bars stay still and only their opacity follows the level.
 */
export function LiveWaveform({ readLevels, className }: { readLevels: (bands: number) => number[]; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const bars = Array.from(root.current?.children ?? []) as HTMLElement[];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const draw = () => {
      const levels = readLevels(5);
      bars.forEach((bar, i) => {
        const level = levels[ORDER[i]] ?? 0;
        if (still) bar.style.opacity = String(0.3 + level * 0.7);
        else bar.style.transform = `scaleY(${0.12 + level * 0.88})`;
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [readLevels]);
  return (
    <span ref={root} aria-hidden data-waveform className={`flex h-7 items-center gap-[3px] ${className ?? ""}`}>
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className="h-full w-[3px] origin-center rounded-full bg-current" style={{ transform: "scaleY(0.12)" }} />
      ))}
    </span>
  );
}
