/**
 * What each plan may do, in one place (CLAUDE.md §6: feature code asks "can this account do X?",
 * never "which plan is it?"). The database enforces the same numbers in its triggers
 * (migrations 0013 and 0015): change them together.
 */
import type { PlanId } from "./plans.ts";

export type Feature = "ai_staging";

const PHOTOS: Record<PlanId, number> = { free: 20, plus: 20, pro: 20, agency: 40, enterprise: 40 };
const FEATURES: Record<Feature, PlanId[]> = {
  ai_staging: ["pro", "agency", "enterprise"],
};

export const asPlanId = (v: unknown): PlanId =>
  v === "plus" || v === "pro" || v === "agency" || v === "enterprise" ? v : "free";

export const photoLimit = (plan: PlanId) => PHOTOS[plan];
export const can = (plan: PlanId, feature: Feature) => FEATURES[feature].includes(plan);

export interface Entitlements {
  plan: PlanId;
  photos: number;
  aiStaging: boolean;
}

export const entitlementsFor = (plan: PlanId): Entitlements => ({
  plan,
  photos: photoLimit(plan),
  aiStaging: can(plan, "ai_staging"),
});
