import "server-only";

import { headers } from "next/headers";

/**
 * Per-visitor and per-instance ceilings on model calls — SERVER ONLY.
 *
 * The AI server actions are public: anyone who can load the site can call
 * them, and every call that reaches the model costs money. This puts two
 * lids on that before public testing:
 *
 *   - a per-visitor budget per kind of call (chat, search, generate), keyed
 *     on the client IP, so one person or script can't burn the balance;
 *   - a per-instance budget across all visitors, so a flood from many
 *     addresses still tops out.
 *
 * When a budget is spent the caller serves the deterministic answer — the
 * same path a missing key takes — so the product keeps working, it just
 * stops spending. Counters are in process memory: on serverless each
 * instance keeps its own, which makes the effective limits a small multiple
 * of the numbers below. That is fine for a first line of defence; proper
 * metering per account lands with identity (CLAUDE.md §10, P0.2).
 */

export type ModelCallKind = "chat" | "search" | "generate" | "speak" | "transcribe" | "plan" | "photo" | "stage" | "nearby";

interface Budget {
  /** Calls allowed per window. */
  limit: number;
  windowMs: number;
}

/** Per visitor. Chat and search are cheap and frequent; generation is not. */
const VISITOR_BUDGET: Record<ModelCallKind, Budget> = {
  chat: { limit: 40, windowMs: 10 * 60_000 },
  search: { limit: 40, windowMs: 10 * 60_000 },
  generate: { limit: 12, windowMs: 60 * 60_000 },
  speak: { limit: 80, windowMs: 10 * 60_000 },
  transcribe: { limit: 40, windowMs: 10 * 60_000 },
  plan: { limit: 40, windowMs: 10 * 60_000 },
  photo: { limit: 120, windowMs: 10 * 60_000 },
  // AI staging costs a few cents an image: a person stages a handful of rooms, not hundreds.
  stage: { limit: 20, windowMs: 60 * 60_000 },
  // Not a model: a shared, fair-use map service. The answers are cached for a week.
  nearby: { limit: 60, windowMs: 10 * 60_000 },
};

const DAY = 24 * 60 * 60_000;

/** A day's ceiling per visitor for the app's routes, which anyone can call directly. */
const VISITOR_DAILY: Partial<Record<ModelCallKind, number>> = { speak: 300, transcribe: 200, plan: 200, photo: 400, stage: 60 };

/** An hour's ceiling per instance for the same routes, whoever is calling. */
const INSTANCE_HOURLY: Partial<Record<ModelCallKind, number>> = { speak: 600, transcribe: 600, plan: 600, photo: 1_500, stage: 200 };

/** Across all visitors on this instance, every kind together. */
const INSTANCE_BUDGET: Budget = { limit: 600, windowMs: 60_000 };

/** Prune the map once it holds this many keys, so idle addresses don't leak. */
const PRUNE_AT = 5_000;

/** key -> timestamps of calls inside the current window, oldest first. */
const calls = new Map<string, number[]>();

/**
 * Record a call against `key` if its budget allows one, sliding-window
 * style. Returns false, recording nothing, when the window is full.
 */
function take(key: string, budget: Budget, now: number): boolean {
  const cutoff = now - budget.windowMs;
  const recent = (calls.get(key) ?? []).filter((t) => t > cutoff);
  if (recent.length >= budget.limit) {
    calls.set(key, recent);
    return false;
  }
  recent.push(now);
  calls.set(key, recent);
  return true;
}

function prune(now: number): void {
  if (calls.size < PRUNE_AT) return;
  const oldest = now - DAY;
  for (const [key, stamps] of calls) {
    if (!stamps.some((t) => t > oldest)) calls.delete(key);
  }
}

/**
 * The visitor's address as the platform reports it. Vercel sets
 * `x-forwarded-for` (client first) and `x-real-ip`. Outside a request —
 * which no caller of this module should be — fall back to one shared bucket
 * rather than throwing.
 */
async function visitorKey(): Promise<string> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    return forwarded || h.get("x-real-ip")?.trim() || "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Whether a model call of this kind may go ahead for the current visitor.
 * Call it only once `isAiEnabled()` is true, right before the model call,
 * so the deterministic path never consumes budget.
 */
export async function allowModelCall(kind: ModelCallKind): Promise<boolean> {
  const now = Date.now();
  prune(now);

  if (!take("instance", INSTANCE_BUDGET, now)) {
    console.warn(`[suzi:limit] instance budget spent — serving fallback for ${kind}.`);
    return false;
  }

  const hourly = INSTANCE_HOURLY[kind];
  if (hourly && !take(`hour:${kind}`, { limit: hourly, windowMs: 60 * 60_000 }, now)) {
    console.warn(`[suzi:limit] hourly instance budget spent for ${kind}.`);
    return false;
  }

  const visitor = await visitorKey();
  const daily = VISITOR_DAILY[kind];
  if (daily && !take(`day:${kind}:${visitor}`, { limit: daily, windowMs: DAY }, now)) {
    console.warn(`[suzi:limit] visitor's daily budget spent for ${kind}.`);
    return false;
  }
  if (!take(`${kind}:${visitor}`, VISITOR_BUDGET[kind], now)) {
    console.warn(`[suzi:limit] visitor budget spent — serving fallback for ${kind}.`);
    return false;
  }

  return true;
}
