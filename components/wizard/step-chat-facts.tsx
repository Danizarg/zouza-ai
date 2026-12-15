"use client";

import { ThinkingDots } from "@/components/motion/thinking-dots";
import { TypewriterText } from "@/components/motion/typewriter-text";
import { Button } from "@/components/ui/button";
import type { ListingFacts } from "@/lib/types";
import { PROPERTY_TYPES } from "@/lib/types";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface ChatTurn {
  role: "ai" | "user";
  text: string;
}

interface QuestionStep {
  ask: string;
  apply: (answer: string, facts: ListingFacts) => ListingFacts | null; // null = couldn't parse, re-ask
  retry: string;
}

function optionalAmount(ask: string, field: "deposit" | "utilities_monthly"): QuestionStep {
  return {
    ask,
    apply: (answer, facts) => {
      if (/\b(skip|no|none|don'?t know)\b/i.test(answer)) return { ...facts, [field]: null };
      const n = parseInt(answer.replace(/[^\d]/g, ""), 10);
      return Number.isNaN(n) ? null : { ...facts, [field]: n || null };
    },
    retry: "Just the number in euros, or \"skip\".",
  };
}

function buildSteps(forRent: boolean): QuestionStep[] {
  return [
    {
      ask: "First, where's the property? (e.g. \"Tosalet, Jávea\")",
      apply: (answer, facts) => {
        if (!answer.trim()) return null;
        const [area, city] = answer.split(",").map((s) => s.trim());
        return { ...facts, address_area: area, city: city || area };
      },
      retry: "I need at least a city or area name to continue.",
    },
    {
      ask: "What kind of property is it — apartment, house, villa, townhouse, penthouse, finca or studio?",
      apply: (answer, facts) => {
        const a = answer.toLowerCase();
        const type =
          PROPERTY_TYPES.find((t) => a.includes(t)) ??
          (/(flat|piso)/.test(a)
            ? "apartment"
            : /(country house|cortijo|masia|farmhouse)/.test(a)
              ? "finca"
              : /(chalet)/.test(a)
                ? "villa"
                : null);
        if (!type) return null;
        return { ...facts, property_type: type };
      },
      retry: "Pick the closest one: apartment, house, villa, townhouse, penthouse, finca or studio.",
    },
    {
      ask: "How many bedrooms?",
      apply: (answer, facts) => {
        const n = parseInt(answer.replace(/\D/g, ""), 10);
        if (Number.isNaN(n)) return null;
        return { ...facts, bedrooms: n };
      },
      retry: "Just a number, e.g. \"3\".",
    },
    {
      ask: "And how many bathrooms?",
      apply: (answer, facts) => {
        const n = parseInt(answer.replace(/\D/g, ""), 10);
        if (Number.isNaN(n)) return null;
        return { ...facts, bathrooms: n };
      },
      retry: "Just a number, e.g. \"2\".",
    },
    {
      ask: "What's the size, in m²?",
      apply: (answer, facts) => {
        const n = parseInt(answer.replace(/\D/g, ""), 10);
        if (Number.isNaN(n)) return null;
        return { ...facts, size_m2: n };
      },
      retry: "Just the number of square metres, e.g. \"90\".",
    },
    {
      ask: "Is it furnished?",
      apply: (answer, facts) => {
        const a = answer.toLowerCase();
        if (/(yes|yeah|furnish)/.test(a)) return { ...facts, furnished: true };
        if (/(no|not|unfurnish)/.test(a)) return { ...facts, furnished: false };
        return null;
      },
      retry: "Just yes or no.",
    },
    {
      ask: "Are pets allowed?",
      apply: (answer, facts) => {
        const a = answer.toLowerCase();
        if (/(yes|yeah|welcome|ok)/.test(a)) return { ...facts, pets_allowed: true };
        if (/(no|not)/.test(a)) return { ...facts, pets_allowed: false };
        return null;
      },
      retry: "Just yes or no.",
    },
    {
      ask: "Any pool, sea view, or garage? Mention any that apply, or say \"none\".",
      apply: (answer, facts) => {
        const a = answer.toLowerCase();
        return {
          ...facts,
          pool: /pool/.test(a) || facts.pool,
          sea_view: /(sea|view|beach)/.test(a) || facts.sea_view,
          garage: /(garage|parking)/.test(a) || facts.garage,
        };
      },
      retry: "Just tell me which apply, or say \"none\".",
    },
    {
      ask: forRent ? "What's the monthly rent, in euros?" : "What's the asking price, in euros?",
      apply: (answer, facts) => {
        const n = parseInt(answer.replace(/[^\d]/g, ""), 10);
        if (Number.isNaN(n) || n <= 0) return null;
        return { ...facts, price: n };
      },
      retry: "Just the number, e.g. \"1500\" or \"450000\".",
    },
    // Money the owner didn't name is never estimated: it stays off the listing.
    ...(forRent ? [optionalAmount("Is there a deposit? Give the amount, or say \"skip\".", "deposit"), optionalAmount("And utilities per month? Give the amount, or say \"skip\".", "utilities_monthly")] : []),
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

  function submit() {
    const answer = input.trim();
    if (!answer || done || thinking) return;
    setInput("");
    const step = steps[stepIndex];
    const next = step.apply(answer, facts);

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
      const reply = isLast ? "Perfect — I'll include all of that. Generating your listing now…" : steps[stepIndex + 1].ask;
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
      <h1 className="text-2xl font-semibold text-ink sm:text-3xl">A few quick questions</h1>
      <p className="mt-2 text-muted">
        Answer like you would in a chat — Suzi fills in the rest.
      </p>

      <div className="mt-8 overflow-hidden rounded-xl border border-border bg-white">
        <div ref={scrollRef} className="h-96 space-y-3 overflow-y-auto px-5 py-4">
          {turns.map((t, i) => (
            <div key={i} className={t.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <p
                className={
                  t.role === "user"
                    ? "max-w-[80%] rounded-xl rounded-br-md bg-brand-900 px-4 py-2.5 text-sm leading-relaxed text-paper"
                    : "max-w-[80%] rounded-xl rounded-bl-md bg-paper-2 px-4 py-2.5 text-sm leading-relaxed text-ink-2"
                }
              >
                {t.role === "ai" && i === typingIndex ? (
                  <TypewriterText text={t.text} onDone={() => setTypingIndex(null)} />
                ) : (
                  t.text
                )}
              </p>
            </div>
          ))}
          {thinking ? (
            <div className="flex justify-start">
              <p className="flex items-center gap-2 rounded-xl rounded-bl-md bg-paper-2 px-4 py-2.5 text-sm text-muted">
                Suzi is thinking <ThinkingDots />
              </p>
            </div>
          ) : null}
        </div>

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
            placeholder={done ? "" : "Type your answer…"}
            disabled={done || thinking}
            aria-label="Your answer"
            autoFocus
            className="flex-1 rounded-lg border border-border bg-white px-4 py-2 text-sm focus:border-brand-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={done || thinking || !input.trim()}
            aria-label="Send"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-900 text-paper disabled:opacity-40 cursor-pointer"
          >
            <Send className="h-4 w-4" aria-hidden />
          </button>
        </form>
      </div>

      <div className="mt-8 flex items-center justify-between">
        <Button variant="ghost" onClick={onBack} disabled={done}>
          Back
        </Button>
      </div>
    </div>
  );
}
