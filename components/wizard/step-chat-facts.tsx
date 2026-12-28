"use client";

import { latinDigits } from "@/lib/amounts";
import { useT } from "@/lib/i18n/client";
import { ThinkingDots } from "@/components/motion/thinking-dots";
import { TypewriterText } from "@/components/motion/typewriter-text";
import { Button } from "@/components/ui/button";
import type { ListingFacts } from "@/lib/types";
import { PROPERTY_TYPES } from "@/lib/types";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Zouza's turns are message keys, so they follow the chosen language; the owner's are their words. */
interface ChatTurn {
  role: "ai" | "user";
  text: string;
}

/** An answer to tap: its label is translated, its value is what the English rules below read. */
interface Choice {
  label: string;
  value: string;
}

interface QuestionStep {
  ask: string;
  choices?: Choice[];
  /** More than one choice can apply: tapping adds it to the answer instead of sending it. */
  several?: boolean;
  apply: (answer: string, facts: ListingFacts) => ListingFacts | null; // null = couldn't parse, re-ask
  retry: string;
}

const YES_NO: Choice[] = [
  { label: "common.yes", value: "yes" },
  { label: "common.no", value: "no" },
];
const SKIP: Choice[] = [{ label: "wizard.q.skip", value: "skip" }];
const TYPES: Choice[] = PROPERTY_TYPES.map((type) => ({ label: `filters.type.${type}`, value: type }));
const EXTRAS: Choice[] = [
  { label: "amenity.pool", value: "pool" },
  { label: "filters.seaView", value: "sea view" },
  { label: "filters.garage", value: "garage" },
  { label: "wizard.q.none", value: "none" },
];

/** Reads an answer given in the words of the buttons, in whichever language they are shown. */
function readChoices(answer: string, step: QuestionStep, t: (key: string) => string): string {
  const said = latinDigits(answer).trim();
  const low = said.toLowerCase();
  if (!step.choices) return said;
  if (step.several) return [said, ...step.choices.filter((c) => low.includes(t(c.label).toLowerCase())).map((c) => c.value)].join(" ");
  const exact = step.choices.find((c) => low === t(c.label).toLowerCase());
  return exact ? exact.value : said;
}

/* German and Spanish answers, checked alongside the English ones. Lookarounds instead of \b,
   which does not work next to accented letters. */
const SKIP_DE_ES = /(?<![a-zà-ÿ])(nein|keine[rsn]?|keins|nichts|überspringen|weiß nicht|omitir|saltar|ninguno|ninguna|nada|no sé)(?![a-zà-ÿ])/i;
const NOT_FURNISHED_DE_ES = /(?<![a-zà-ÿ])(nein|nicht|unmöbliert|sin amueblar)(?![a-zà-ÿ])/i;
const FURNISHED_DE_ES = /(?<![a-zà-ÿ])(ja|sí|möbliert|amueblado|amueblada)(?![a-zà-ÿ])|^\s*(si|claro)(?![a-zà-ÿ])/i;
const NO_PETS_DE_ES = /(?<![a-zà-ÿ])(nein|keine?|nicht)(?![a-zà-ÿ])/i;
const PETS_DE_ES = /(?<![a-zà-ÿ])(ja|sí|erlaubt|willkommen|permitidas|permitidos|se permiten)(?![a-zà-ÿ])|^\s*(si|claro)(?![a-zà-ÿ])/i;

/** German and Spanish names of the property types, for answers no English word matched. */
const TYPE_DE_ES: [RegExp, ListingFacts["property_type"]][] = [
  [/reihenhaus|adosad/, "townhouse"],
  [/penthaus|ático|atico/, "penthouse"],
  [/wohnung|apartamento/, "apartment"],
  [/landhaus/, "finca"],
  [/estudio/, "studio"],
  [/haus|casa/, "house"],
];

function optionalAmount(ask: string, field: "deposit" | "utilities_monthly"): QuestionStep {
  return {
    ask,
    choices: SKIP,
    apply: (answer, facts) => {
      if (/\b(skip|no|none|don'?t know)\b/i.test(answer) || SKIP_DE_ES.test(answer)) return { ...facts, [field]: null };
      const n = parseInt(answer.replace(/[^\d]/g, ""), 10);
      return Number.isNaN(n) ? null : { ...facts, [field]: n || null };
    },
    retry: "wizard.q.amountRetry",
  };
}

function buildSteps(forRent: boolean): QuestionStep[] {
  return [
    {
      ask: "wizard.q.where",
      apply: (answer, facts) => {
        if (!answer.trim()) return null;
        const [area, city] = answer.split(",").map((s) => s.trim());
        return { ...facts, address_area: area, city: city || area };
      },
      retry: "wizard.q.whereRetry",
    },
    {
      ask: "wizard.q.type",
      choices: TYPES,
      apply: (answer, facts) => {
        const a = answer.toLowerCase();
        const type =
          // Longest name first: "penthouse" and "townhouse" contain "house".
          [...PROPERTY_TYPES].sort((x, y) => y.length - x.length).find((t) => a.includes(t)) ??
          (/(flat|piso)/.test(a)
            ? "apartment"
            : /(country house|cortijo|masia|farmhouse)/.test(a)
              ? "finca"
              : /(chalet)/.test(a)
                ? "villa"
                : (TYPE_DE_ES.find(([pattern]) => pattern.test(a))?.[1] ?? null));
        if (!type) return null;
        return { ...facts, property_type: type };
      },
      retry: "wizard.q.typeRetry",
    },
    {
      ask: "wizard.q.bedrooms",
      apply: (answer, facts) => {
        const n = parseInt(answer.replace(/\D/g, ""), 10);
        if (Number.isNaN(n)) return null;
        return { ...facts, bedrooms: n };
      },
      retry: "wizard.q.bedroomsRetry",
    },
    {
      ask: "wizard.q.bathrooms",
      apply: (answer, facts) => {
        const n = parseInt(answer.replace(/\D/g, ""), 10);
        if (Number.isNaN(n)) return null;
        return { ...facts, bathrooms: n };
      },
      retry: "wizard.q.bathroomsRetry",
    },
    {
      ask: "wizard.q.size",
      apply: (answer, facts) => {
        const n = parseInt(answer.replace(/\D/g, ""), 10);
        if (Number.isNaN(n)) return null;
        return { ...facts, size_m2: n };
      },
      retry: "wizard.q.sizeRetry",
    },
    {
      ask: "wizard.q.furnished",
      choices: YES_NO,
      apply: (answer, facts) => {
        const a = answer.toLowerCase();
        if (NOT_FURNISHED_DE_ES.test(a)) return { ...facts, furnished: false };
        // "No" first: "unfurnished" and "not furnished" contain "furnished".
        if (/\b(no|nope|not)\b|unfurnish/.test(a)) return { ...facts, furnished: false };
        if (/\b(yes|yeah|yep)\b|furnish/.test(a)) return { ...facts, furnished: true };
        if (FURNISHED_DE_ES.test(a)) return { ...facts, furnished: true };
        return null;
      },
      retry: "wizard.q.yesNoRetry",
    },
    {
      ask: "wizard.q.pets",
      choices: YES_NO,
      apply: (answer, facts) => {
        const a = answer.toLowerCase();
        if (NO_PETS_DE_ES.test(a)) return { ...facts, pets_allowed: false };
        if (/(yes|yeah|welcome|ok)/.test(a)) return { ...facts, pets_allowed: true };
        if (/(no|not)/.test(a)) return { ...facts, pets_allowed: false };
        if (PETS_DE_ES.test(a)) return { ...facts, pets_allowed: true };
        return null;
      },
      retry: "wizard.q.yesNoRetry",
    },
    {
      ask: "wizard.q.extras",
      choices: EXTRAS,
      several: true,
      apply: (answer, facts) => {
        const a = answer.toLowerCase();
        return {
          ...facts,
          pool: /pool|piscina/.test(a) || facts.pool,
          sea_view: /(sea|view|beach|meer|strand|playa|vistas? al mar)/.test(a) || facts.sea_view,
          garage: /(garage|parking|stellplatz|parkplatz|garaje|aparcamiento)/.test(a) || facts.garage,
        };
      },
      retry: "wizard.q.extrasRetry",
    },
    {
      ask: forRent ? "wizard.q.rent" : "wizard.q.price",
      apply: (answer, facts) => {
        const n = parseInt(answer.replace(/[^\d]/g, ""), 10);
        if (Number.isNaN(n) || n <= 0) return null;
        return { ...facts, price: n };
      },
      retry: "wizard.q.priceRetry",
    },
    // Money the owner didn't name is never estimated: it stays off the listing.
    ...(forRent ? [optionalAmount("wizard.q.deposit", "deposit"), optionalAmount("wizard.q.utilities", "utilities_monthly")] : []),
  ];
}

/** Chat-driven replacement for a facts form — the owner answers a short sequence of questions instead of filling fields. */
export function StepChatFacts({
  facts,
  onChange,
  onBack,
  onContinue,
}: {
  facts: ListingFacts;
  onChange: (facts: ListingFacts) => void;
  onBack: () => void;
  /**
   * Receives the completed facts directly. The parent's `facts` state has
   * been updated via `onChange` by this point, but the `onContinue` we hold
   * is from the render *before* that update, so its own closure over `facts`
   * is one answer behind — passing the value explicitly is what makes the
   * last answer survive.
   */
  onContinue: (facts: ListingFacts) => void;
}) {
  const t = useT();
  const [steps] = useState(() => buildSteps(facts.intent === "rent_out"));
  const [stepIndex, setStepIndex] = useState(0);
  const [turns, setTurns] = useState<ChatTurn[]>(() => [{ role: "ai", text: steps[0].ask }]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [typingIndex, setTypingIndex] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, thinking]);

  function submit(tapped?: string) {
    const answer = (tapped ?? input).trim();
    if (!answer || done || thinking) return;
    setInput("");
    const step = steps[stepIndex];
    const next = step.apply(readChoices(answer, step, t), facts);

    setTurns((prev) => [...prev, { role: "user", text: answer }]);
    setThinking(true);

    window.setTimeout(() => {
      if (!next) {
        setTurns((prev) => {
          const nextTurns = [...prev, { role: "ai" as const, text: step.retry }];
          setTypingIndex(nextTurns.length - 1);
          return nextTurns;
        });
        setThinking(false);
        return;
      }

      onChange(next);
      const isLast = stepIndex === steps.length - 1;
      const reply = isLast ? "wizard.q.done" : steps[stepIndex + 1].ask;
      setTurns((prev) => {
        const nextTurns = [...prev, { role: "ai" as const, text: reply }];
        setTypingIndex(nextTurns.length - 1);
        return nextTurns;
      });
      setThinking(false);

      if (isLast) {
        setDone(true);
        window.setTimeout(() => onContinue(next), 1400);
      } else {
        setStepIndex((i) => i + 1);
      }
    }, 550);
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl">{t("wizard.questionsTitle")}</h1>
      <p className="mt-2 text-muted">
        {t("wizard.questionsHint")}
      </p>

      <div className="mt-8 overflow-hidden rounded-xl border border-border bg-white">
        <div ref={scrollRef} className="h-96 space-y-3 overflow-y-auto px-5 py-4">
          {turns.map((turn, i) => (
            <div key={i} className={turn.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <p
                className={
                  turn.role === "user"
                    ? "max-w-[80%] rounded-xl rounded-ee-md bg-brand-900 px-4 py-2.5 text-sm leading-relaxed text-paper"
                    : "max-w-[80%] rounded-xl rounded-es-md bg-paper-2 px-4 py-2.5 text-sm leading-relaxed text-ink-2"
                }
              >
                {turn.role === "ai" && i === typingIndex ? (
                  <TypewriterText text={t(turn.text)} onDone={() => setTypingIndex(null)} />
                ) : turn.role === "ai" ? (
                  t(turn.text)
                ) : (
                  turn.text
                )}
              </p>
            </div>
          ))}
          {thinking ? (
            <div className="flex justify-start">
              <p className="flex items-center gap-2 rounded-xl rounded-es-md bg-paper-2 px-4 py-2.5 text-sm text-muted">
                {t("chat.thinking")} <ThinkingDots />
              </p>
            </div>
          ) : null}
        </div>

        {steps[stepIndex].choices && !done && !thinking ? (
          <div className="flex flex-wrap gap-2 px-5 pb-4">
            {steps[stepIndex].choices.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => {
                  const label = t(c.label);
                  if (!steps[stepIndex].several || c.value === "none") submit(label);
                  else if (!input.toLowerCase().includes(label.toLowerCase())) setInput(input.trim() ? `${input.trim()}, ${label}` : label);
                }}
                className="min-h-10 cursor-pointer rounded-full border border-border bg-white px-4 text-sm font-medium text-ink hover:border-brand-500"
              >
                {t(c.label)}
              </button>
            ))}
          </div>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex items-center gap-2 border-t border-border bg-paper px-5 py-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={done ? "" : t("wizard.typeAnswer")}
            disabled={done || thinking}
            aria-label={t("confirm.answer")}
            autoFocus
            className="flex-1 rounded-lg border border-border bg-white px-4 py-2 text-sm focus:border-brand-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={done || thinking || !input.trim()}
            aria-label={t("chat.send")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-900 text-paper disabled:opacity-40 cursor-pointer"
          >
            <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </button>
        </form>
      </div>

      <div className="mt-8 flex items-center justify-between">
        <Button variant="ghost" onClick={onBack} disabled={done}>
          {t("common.back")}
        </Button>
      </div>
    </div>
  );
}
