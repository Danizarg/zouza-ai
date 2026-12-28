"use client";

import { checkListingAction, generateListingAction, locateAreaAction } from "@/app/actions";
import { NO_PLAN, type FloorPlanValue } from "@/components/floor-plan/field";
import { saveFloorPlan } from "@/lib/save-floor-plan";
import { StepChatFacts } from "@/components/wizard/step-chat-facts";
import { factsContext, StepDetails } from "@/components/wizard/step-details";
import { StepGenerating } from "@/components/wizard/step-generating";
import { StepIntent, type WizardOffer } from "@/components/wizard/step-intent";
import { StepPhotos, type WizardPhoto } from "@/components/wizard/step-photos";
import { StepPreview } from "@/components/wizard/step-preview";
import { StepPublish } from "@/components/wizard/step-publish";
import { StepReview } from "@/components/wizard/step-review";
import { WizardProgress } from "@/components/wizard/progress";
import { buildListing } from "@/lib/build-listing";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Confirmation } from "@/lib/listing-details";
import { emptyDetails, evaluate, type DetailsValue } from "@/lib/listing-draft";
import { saveLocalListing } from "@/lib/local-listings";
import { publishListing } from "@/lib/publish-listing";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { GeneratedListingContent, Listing, ListingFacts } from "@/lib/types";
import Link from "next/link";
import { useRef, useState } from "react";

const DEFAULT_FACTS: ListingFacts = {
  intent: "rent_out",
  title: "",
  address_area: "",
  city: "",
  country: "Spain",
  property_type: "apartment",
  bedrooms: 2,
  bathrooms: 1,
  size_m2: 70,
  floor: null,
  pool: false,
  sea_view: false,
  garage: false,
  pets_allowed: false,
  furnished: false,
  price: 0,
  utilities_monthly: null,
  deposit: null,
  available_from: "",
  owner_rules: "",
  notes: "",
  photo_count: 0,
};

/** The chat's yes/no answers become amenities to describe; money it collected seeds the form. */
function seedDetails(facts: ListingFacts, current: DetailsValue): DetailsValue {
  const amenities = [...current.amenities];
  if (facts.pool && !amenities.some((a) => a.kind === "pool")) amenities.push({ kind: "pool", access: null });
  if (facts.garage && !amenities.some((a) => a.kind === "parking")) amenities.push({ kind: "parking", access: null });
  return {
    ...current,
    amenities,
    deposit: current.deposit ?? facts.deposit,
    utilities_monthly: current.utilities_monthly ?? facts.utilities_monthly,
  };
}

/** What the generation prompt and the AI check read from the details step. */
function withDetails(facts: ListingFacts, details: DetailsValue): ListingFacts {
  return {
    ...facts,
    deposit: details.deposit,
    utilities_monthly: details.utilities_monthly,
    details: {
      amenities: details.amenities,
      other_details: details.other_details,
      max_occupants: details.max_occupants,
      currency: details.currency,
      advance_rent_months: details.advance_rent_months,
      advance_includes_first_month: details.advance_includes_first_month,
      upfront_charges: details.upfront_charges,
      rental_conditions: details.rental_conditions,
      rent_to_own: details.rent_to_own,
    },
  };
}

export function Wizard() {
  const t = useT();
  const locale = useLocale();
  const [step, setStep] = useState(1);
  const [offer, setOffer] = useState<WizardOffer | null>(null);
  const [photos, setPhotos] = useState<WizardPhoto[]>([]);
  const [floorPlan, setFloorPlan] = useState<FloorPlanValue>(NO_PLAN);
  const [facts, setFacts] = useState<ListingFacts>(DEFAULT_FACTS);
  const [details, setDetails] = useState<DetailsValue>(() => emptyDetails());
  const [aiQuestions, setAiQuestions] = useState<Confirmation[]>([]);
  const [checking, setChecking] = useState(false);
  const [content, setContent] = useState<GeneratedListingContent | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [publishing, setPublishing] = useState<"published" | "draft" | null>(null);
  const [publishError, setPublishError] = useState<{ message: string; needsSignIn: boolean } | null>(null);
  const animationDoneRef = useRef(false);
  const generatedRef = useRef<GeneratedListingContent | null>(null);

  // The generation screen only advances once its animation has played *and* the AI call has
  // resolved — whichever finishes last calls this (refs, not an effect watching state).
  function tryAdvancePastGenerating() {
    if (animationDoneRef.current && generatedRef.current) {
      setContent(generatedRef.current);
      setStep(6);
    }
  }

  // `finalFacts` comes from the chat step rather than this component's `facts` state: the
  // callback the chat step holds was created before the last answer was applied.
  function handleFactsSubmit(finalFacts: ListingFacts) {
    const seeded = seedDetails(finalFacts, details);
    setFacts(finalFacts);
    setDetails(seeded);
    setStep(4);
    setChecking(true);
    checkListingAction({ ...withDetails(finalFacts, seeded), language: locale }, locale)
      .then((questions) => setAiQuestions(questions as Confirmation[]))
      .catch(() => setAiQuestions([]))
      .finally(() => setChecking(false));
  }

  function handleDetailsSubmit() {
    setStep(5);
    animationDoneRef.current = false;
    generatedRef.current = null;
    setContent(null);
    generateListingAction({ ...withDetails(facts, details), photo_count: photos.length, language: locale }).then((generated) => {
      generatedRef.current = generated;
      tryAdvancePastGenerating();
    });
  }

  const ctx = factsContext(facts, aiQuestions);
  const evaluation = evaluate(details, ctx);
  // What the published listing will carry: the owner's answers plus Zouza's open questions.
  const detailsForSave: DetailsValue = { ...details, responses: evaluation.confirmations };

  async function handleSave(status: "published" | "draft") {
    if (!content) return;
    setPublishing(status);
    setPublishError(null);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      // A real row under the signed-in owner, or a clear reason why not.
      const result = await publishListing(supabase, {
        facts,
        content,
        photos: photos.map((p) => p.file),
        categories: photos.map((p) => p.category ?? null),
        coverIndex: Math.max(0, photos.findIndex((p) => p.cover)),
        position: await locateAreaAction(facts.address_area, facts.city, facts.country).catch(() => null),
        details: detailsForSave,
        locale: content.language ?? "en",
        status,
      });
      // The listing is saved either way; a plan that failed to store can be added from the editor.
      if (result.ok && floorPlan.url) await saveFloorPlan(supabase, result.listing.id, floorPlan).catch(() => null);
      setPublishing(null);
      if (!result.ok) {
        setPublishError({
          message: result.blocker ? t(`publish.blocked.${result.blocker}`) : result.error,
          needsSignIn: Boolean(result.needsSignIn),
        });
        return;
      }
      setListing(result.listing);
      setStep(8);
      return;
    }

    // Mock mode: the browser is the database.
    const finalListing = buildListing(facts, content, photos.map((p) => p.previewUrl), "local-owner", detailsForSave, { locale: content.language ?? "en", status });
    finalListing.floor_plan_url = floorPlan.url;
    finalListing.floor_plan_model = floorPlan.model as unknown as Record<string, unknown> | null;
    finalListing.floor_plan_model_status = floorPlan.model ? floorPlan.status : "none";
    saveLocalListing(finalListing);
    setListing(finalListing);
    setPublishing(null);
    setStep(8);
  }

  return (
    <div className="container-page max-w-3xl py-10 md:py-14">
      {step < 8 ? (
        <div className="mb-10">
          <WizardProgress step={step} />
        </div>
      ) : null}

      {step === 1 ? (
        <StepIntent
          value={offer}
          onSelect={(v) => {
            setOffer(v);
            const rto = v === "rent_to_own";
            setFacts((f) => ({ ...f, intent: v === "sell" ? "sell" : "rent_out", rent_to_own: rto }));
            setDetails((d) => ({
              ...d,
              rent_to_own: rto ? d.rent_to_own ?? { term_months: 0, purchase_price: 0, credit: { type: "partial" } } : null,
            }));
          }}
          onContinue={() => offer && setStep(2)}
        />
      ) : null}

      {step === 2 ? (
        <StepPhotos photos={photos} onChange={setPhotos} floorPlan={floorPlan} onFloorPlan={setFloorPlan} onBack={() => setStep(1)} onContinue={() => setStep(3)} />
      ) : null}

      {step === 3 ? (
        <StepChatFacts facts={facts} onChange={setFacts} onBack={() => setStep(2)} onContinue={handleFactsSubmit} />
      ) : null}

      {step === 4 ? (
        <StepDetails
          facts={facts}
          onFactsChange={setFacts}
          details={details}
          onChange={setDetails}
          aiQuestions={aiQuestions}
          checking={checking}
          onBack={() => setStep(3)}
          onContinue={handleDetailsSubmit}
        />
      ) : null}

      {step === 5 ? (
        <StepGenerating
          onDone={() => {
            animationDoneRef.current = true;
            tryAdvancePastGenerating();
          }}
        />
      ) : null}

      {step === 6 && content ? (
        <StepReview content={content} onChange={setContent} onBack={() => setStep(4)} onContinue={() => setStep(7)} />
      ) : null}

      {step === 7 && content ? (
        <>
          {publishError ? (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-ink-2"
            >
              <p>{publishError.message}</p>
              {publishError.needsSignIn ? (
                <Link href="/auth/sign-in?next=%2Flist-with-ai" className="font-medium text-brand-600 hover:text-brand-700">
                  {t("nav.signIn")}
                </Link>
              ) : null}
            </div>
          ) : null}
          <StepPreview
            listing={buildListing(facts, content, photos.map((p) => p.previewUrl), "local-owner", detailsForSave, { locale: content.language ?? "en" })}
            blockers={evaluation.blockers}
            onBack={() => setStep(4)}
            onEditDetails={() => setStep(4)}
            onPublish={() => handleSave("published")}
            onSaveDraft={() => handleSave("draft")}
            publishing={publishing}
          />
        </>
      ) : null}

      {step === 8 && listing ? <StepPublish listing={listing} /> : null}

      {!isSupabaseConfigured() && step < 8 ? (
        <p className="mt-10 text-center text-xs text-muted">
          {t("wizard.demoMode")}
        </p>
      ) : null}
    </div>
  );
}
