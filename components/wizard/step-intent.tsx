"use client";

import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { KeyRound, Landmark, Repeat } from "lucide-react";

/** What the owner wants. Rent-to-own is a rental with a purchase option (intent "rent_out"). */
export type WizardOffer = "rent_out" | "sell" | "rent_to_own";

const OPTIONS: { value: WizardOffer; icon: typeof KeyRound; label: string; hint: string }[] = [
  { value: "rent_out", icon: KeyRound, label: "listingType.rent", hint: "listingType.rent.hint" },
  { value: "sell", icon: Landmark, label: "listingType.sale", hint: "listingType.sale.hint" },
  { value: "rent_to_own", icon: Repeat, label: "listingType.rentToOwn", hint: "listingType.rentToOwn.hint" },
];

export function StepIntent({
  value,
  onSelect,
  onContinue,
}: {
  value: WizardOffer | null;
  onSelect: (offer: WizardOffer) => void;
  onContinue: () => void;
}) {
  const t = useT();
  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl">{t("listingType.label")}</h1>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {OPTIONS.map(({ value: v, icon: Icon, label, hint }) => (
          <button
            key={v}
            type="button"
            onClick={() => onSelect(v)}
            aria-pressed={value === v}
            className={`flex flex-col items-start gap-3 rounded-xl border-2 p-6 text-start transition-colors ${
              value === v ? "border-brand-500 bg-brand-50" : "border-border bg-white hover:border-border-strong"
            }`}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-900 text-brand-300">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="font-display text-xl font-semibold text-ink">{t(label)}</span>
            <span className="text-sm leading-relaxed text-muted">{t(hint)}</span>
          </button>
        ))}
      </div>

      <div className="mt-8 flex justify-end">
        <Button disabled={!value} onClick={onContinue}>
          {t("common.continue")}
        </Button>
      </div>
    </div>
  );
}
