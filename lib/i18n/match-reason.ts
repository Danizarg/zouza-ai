import type { SearchMatchReason } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import type { Translate } from "./core";

/** What a home has that was asked for: "3 bedrooms", "Sea view", "€900 ≤ €1,000" (its price and the budget). */
export function reasonText(r: SearchMatchReason, t: Translate, locale: string): string {
  if (r.key) return t(r.key, { n: r.n ?? 0 });
  // Isolated, so the two amounts keep their order in right-to-left text.
  if (r.price && r.budget) return `\u2066${formatPrice(r.price, locale)} ${r.price <= r.budget ? "≤" : ">"} ${formatPrice(r.budget, locale)}\u2069`;
  return r.text ?? "";
}
