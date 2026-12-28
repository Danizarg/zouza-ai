"use client";

import { ConfirmationsPanel, DetailsEditor } from "@/components/listing-editor/details-editor";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import type { Confirmation } from "@/lib/listing-details";
import { evaluate, patchFromAnswer, type DetailsValue } from "@/lib/listing-draft";
import type { ListingFacts } from "@/lib/types";

export function factsContext(facts: ListingFacts, extra: Confirmation[]) {
  return {
    mode: facts.intent === "rent_out" ? "rent" : "buy",
    price_monthly: facts.intent === "rent_out" ? facts.price || null : null,
    bedrooms: facts.bedrooms,
    bathrooms: facts.bathrooms,
    size_m2: facts.size_m2,
    furnished: facts.furnished,
    pets_allowed: facts.pets_allowed,
    free_text: [facts.notes, facts.owner_rules].filter(Boolean).join("\n"),
    extra,
  };
}

/**
 * Step 4: what the chat can't settle in a sentence. Amenities and who may use them, other details,
 * rental conditions and the total at move-in, occupancy, rent-to-own terms, and Zouza's questions.
 * Moving on is always allowed: the listing can be saved as a draft. Publishing waits for answers.
 */
export function StepDetails({
  facts,
  onFactsChange,
  details,
  onChange,
  aiQuestions,
  checking,
  onBack,
  onContinue,
}: {
  facts: ListingFacts;
  onFactsChange: (facts: ListingFacts) => void;
  details: DetailsValue;
  onChange: (details: DetailsValue) => void;
  aiQuestions: Confirmation[];
  checking: boolean;
  onBack: () => void;
  onContinue: () => void;
}) {
  const t = useT();
  const ctx = factsContext(facts, aiQuestions);
  const { amenities, confirmations } = evaluate(details, ctx);
  const mode = ctx.mode;

  function respond(c: Confirmation) {
    const others = details.responses.filter((r) => r.key !== c.key);
    if (c.status === "confirmed" && c.answer) {
      const patch = patchFromAnswer(c.key, c.answer);
      if (patch) onFactsChange({ ...facts, ...patch });
    }
    onChange({ ...details, responses: [...others, c] });
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl">{t("details.title")}</h1>
      {checking ? <p className="mt-2 text-sm text-muted">{t("confirm.checking")}</p> : null}

      <div className="mt-8 space-y-6">
        <ConfirmationsPanel confirmations={confirmations} onRespond={respond} />
        <DetailsEditor
          value={details}
          onChange={onChange}
          mode={mode}
          amenities={amenities}
          rent={facts.intent === "rent_out" ? facts.price || null : null}
          onRentChange={(n) => onFactsChange({ ...facts, price: n ?? 0 })}
        />
      </div>

      <div className="mt-8 flex items-center justify-between">
        <Button variant="ghost" onClick={onBack}>
          {t("common.back")}
        </Button>
        <Button onClick={onContinue}>{t("common.continue")}</Button>
      </div>
    </div>
  );
}
