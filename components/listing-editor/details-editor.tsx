"use client";

import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { parseAmount } from "@/lib/amounts";
import { useLocale, useT } from "@/lib/i18n/client";
import {
  AMENITY_ACCESS,
  AMENITY_KINDS,
  FEE_PERIODS,
  formatMoney,
  moveInBreakdown,
  rentToOwnSummary,
  type Amenity,
  type AmenityKind,
  type Confirmation,
  type RentToOwn,
} from "@/lib/listing-details";
import { CURRENCIES, type DetailsValue } from "@/lib/listing-draft";
import { cn } from "@/lib/utils";
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";

const toNumber = parseAmount;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-white p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
      {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function MoneyInput({
  value,
  onChange,
  id,
  currency,
  placeholder,
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  id: string;
  currency: string;
  placeholder?: string;
}) {
  // What was typed stays as typed ("99.", "1.200") for as long as it means the stored amount.
  const [typed, setTyped] = useState("");
  return (
    <div className="relative">
      <Input
        id={id}
        inputMode="decimal"
        value={typed && parseAmount(typed) === value ? typed : (value ?? "")}
        placeholder={placeholder}
        onChange={(e) => {
          setTyped(e.target.value);
          onChange(parseAmount(e.target.value));
        }}
        className="pe-14"
      />
      <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-xs text-muted">{currency}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function AmenityRow({
  amenity,
  onChange,
  onRemove,
  currency,
  needsAnswer,
}: {
  amenity: Amenity;
  onChange: (a: Amenity) => void;
  onRemove: () => void;
  currency: string;
  needsAnswer: boolean;
}) {
  const t = useT();
  const id = useId();
  return (
    <div className={cn("rounded-lg border p-4", needsAnswer ? "border-danger/40 bg-danger/5" : "border-border")}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium text-ink">
          {amenity.kind === "other" ? amenity.label || t("amenity.other") : t(`amenity.${amenity.kind}`)}
        </p>
        <button type="button" onClick={onRemove} className="cursor-pointer text-muted hover:text-danger" aria-label={t("common.remove")}>
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {needsAnswer ? (
        <p className="mt-2 flex items-start gap-2 text-sm text-ink-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
          {t(`confirm.amenityAccess.${amenity.kind}`, { name: amenity.label ?? t("amenity.other") })}
        </p>
      ) : null}
      {amenity.kind === "other" ? (
        <div className="mt-3">
          <Label htmlFor={`${id}-name`}>{t("amenities.otherName")}</Label>
          <Input id={`${id}-name`} value={amenity.label ?? ""} maxLength={80} onChange={(e) => onChange({ ...amenity, label: e.target.value })} />
        </div>
      ) : null}
      <fieldset className="mt-3">
        <legend className="mb-1.5 text-sm font-medium text-ink-2">{t("amenities.access")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {AMENITY_ACCESS.map((a) => (
            <label
              key={a}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm",
                amenity.access === a ? "border-brand-500 bg-brand-50 text-ink" : "border-border text-ink-2 hover:border-border-strong",
              )}
            >
              <input type="radio" name={`${id}-access`} checked={amenity.access === a} onChange={() => onChange({ ...amenity, access: a })} />
              {t(`access.${a}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {amenity.access === "other" || amenity.access_note ? (
        <div className="mt-3">
          <Label htmlFor={`${id}-note`}>{t("amenities.accessNote")}</Label>
          <Input id={`${id}-note`} value={amenity.access_note ?? ""} maxLength={600} onChange={(e) => onChange({ ...amenity, access_note: e.target.value })} />
        </div>
      ) : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <Label htmlFor={`${id}-cond`} hint={t("common.optional")}>{t("amenities.conditions")}</Label>
          <Input id={`${id}-cond`} value={amenity.conditions ?? ""} maxLength={600} onChange={(e) => onChange({ ...amenity, conditions: e.target.value })} />
        </div>
        <div>
          <Label htmlFor={`${id}-fee`} hint={t("common.optional")}>{t("amenities.fee")}</Label>
          <div className="flex gap-2">
            <div className="w-32">
              <MoneyInput
                id={`${id}-fee`}
                currency={currency}
                value={amenity.fee?.amount ?? null}
                onChange={(n) => onChange({ ...amenity, fee: n && n > 0 ? { amount: n, period: amenity.fee?.period ?? "month" } : null })}
              />
            </div>
            <Select
              aria-label={t("amenities.fee")}
              value={amenity.fee?.period ?? "month"}
              disabled={!amenity.fee}
              onChange={(e) => amenity.fee && onChange({ ...amenity, fee: { ...amenity.fee, period: e.target.value as (typeof FEE_PERIODS)[number] } })}
              className="w-36"
            >
              {FEE_PERIODS.map((p) => (
                <option key={p} value={p}>{t(`fee.${p}`)}</option>
              ))}
            </Select>
          </div>
        </div>
      </div>
    </div>
  );
}

function AmenitiesEditor({
  amenities,
  onChange,
  onDismiss,
  currency,
}: {
  amenities: Amenity[];
  onChange: (next: Amenity[]) => void;
  /** Removing an amenity Zouza found in the owner's text: remembered so it isn't asked again. */
  onDismiss: (kind: AmenityKind) => void;
  currency: string;
}) {
  const t = useT();
  const [adding, setAdding] = useState<AmenityKind>("pool");
  return (
    <Section title={t("amenities.title")} hint={t("amenities.hint")}>
      {amenities.length === 0 ? <p className="text-sm text-muted">{t("amenities.none")}</p> : null}
      {amenities.map((a, i) => (
        <AmenityRow
          key={`${a.kind}-${i}`}
          amenity={a}
          currency={currency}
          needsAnswer={!a.access}
          onChange={(next) => onChange(amenities.map((x, j) => (j === i ? next : x)))}
          onRemove={() => {
            if (!a.access) onDismiss(a.kind);
            onChange(amenities.filter((_, j) => j !== i));
          }}
        />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label={t("amenities.add")} value={adding} onChange={(e) => setAdding(e.target.value as AmenityKind)} className="w-48">
          {AMENITY_KINDS.map((k) => (
            <option key={k} value={k}>{t(`amenity.${k}`)}</option>
          ))}
        </Select>
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...amenities, { kind: adding, access: null }])}>
          <Plus className="h-4 w-4" aria-hidden />
          {t("amenities.add")}
        </Button>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */

function RentalEditor({
  value,
  onChange,
  rent,
  onRentChange,
}: {
  value: DetailsValue;
  onChange: (patch: Partial<DetailsValue>) => void;
  rent: number | null;
  onRentChange: (n: number | null) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const id = useId();
  const breakdown = moveInBreakdown({
    currency: value.currency,
    rent,
    utilities_monthly: value.utilities_monthly,
    deposit: value.deposit,
    advance_rent_months: value.advance_rent_months,
    advance_includes_first_month: value.advance_includes_first_month,
    upfront_charges: value.upfront_charges,
    option_fee: value.rent_to_own?.option_fee,
  });
  return (
    <Section title={t("rental.title")} hint={t("rental.hint")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-cur`}>{t("rental.currency")}</Label>
          <Select id={`${id}-cur`} value={value.currency} onChange={(e) => onChange({ currency: e.target.value })}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor={`${id}-rent`}>{t("rental.rent")}</Label>
          <MoneyInput id={`${id}-rent`} currency={value.currency} value={rent} onChange={onRentChange} />
        </div>
        <div>
          <Label htmlFor={`${id}-dep`}>{t("rental.deposit")}</Label>
          <MoneyInput id={`${id}-dep`} currency={value.currency} value={value.deposit} onChange={(n) => onChange({ deposit: n })} />
        </div>
        <div>
          <Label htmlFor={`${id}-util`} hint={t("common.optional")}>{t("rental.utilities")}</Label>
          <MoneyInput id={`${id}-util`} currency={value.currency} value={value.utilities_monthly} onChange={(n) => onChange({ utilities_monthly: n })} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor={`${id}-adv`}>{t("rental.advance")}</Label>
          <Input
            id={`${id}-adv`}
            type="number"
            min={0}
            max={24}
            step={1}
            value={value.advance_rent_months ?? ""}
            onChange={(e) => onChange({ advance_rent_months: toNumber(e.target.value) })}
            className="w-32"
          />
          {value.advance_rent_months ? (
            <label className="mt-2 flex items-center gap-2 text-sm text-ink-2">
              <input
                type="checkbox"
                checked={value.advance_includes_first_month}
                onChange={(e) => onChange({ advance_includes_first_month: e.target.checked })}
              />
              {t("rental.advanceIncludesFirst")}
            </label>
          ) : null}
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-medium text-ink-2">{t("rental.charges")}</p>
        <div className="space-y-2">
          {value.upfront_charges.map((c, i) => (
            <div key={i} className="flex gap-2">
              <Input
                aria-label={t("rental.chargeLabel")}
                placeholder={t("rental.chargeLabel")}
                value={c.label}
                maxLength={80}
                onChange={(e) => onChange({ upfront_charges: value.upfront_charges.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
              />
              <div className="w-40 shrink-0">
                <MoneyInput
                  id={`${id}-charge-${i}`}
                  currency={value.currency}
                  value={c.amount || null}
                  onChange={(n) => onChange({ upfront_charges: value.upfront_charges.map((x, j) => (j === i ? { ...x, amount: n ?? 0 } : x)) })}
                />
              </div>
              <button
                type="button"
                className="cursor-pointer px-2 text-muted hover:text-danger"
                aria-label={t("common.remove")}
                onClick={() => onChange({ upfront_charges: value.upfront_charges.filter((_, j) => j !== i) })}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ upfront_charges: [...value.upfront_charges, { label: "", amount: 0 }] })}>
            <Plus className="h-4 w-4" aria-hidden />
            {t("rental.addCharge")}
          </Button>
        </div>
      </div>

      <div>
        <Label htmlFor={`${id}-cond`} hint={t("common.optional")}>{t("rental.conditions")}</Label>
        <Textarea
          id={`${id}-cond`}
          value={value.rental_conditions}
          maxLength={4000}
          placeholder={t("rental.conditionsPlaceholder")}
          onChange={(e) => onChange({ rental_conditions: e.target.value })}
        />
      </div>

      <MoveInTable breakdown={breakdown} locale={locale} />
      {breakdown.problems.length > 0 ? (
        <ul className="space-y-1 text-sm text-danger">
          {breakdown.problems.map((p) => (
            <li key={p}>{t(p)}</li>
          ))}
        </ul>
      ) : null}

      <label
        className={cn(
          "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm",
          value.rental_conditions_declared ? "border-brand-500 bg-brand-50 text-ink" : "border-danger/40 bg-danger/5 text-ink-2",
        )}
      >
        <input
          type="checkbox"
          className="mt-0.5"
          checked={value.rental_conditions_declared}
          onChange={(e) => onChange({ rental_conditions_declared: e.target.checked })}
        />
        {t("rental.declare")}
      </label>
      <p className="text-xs leading-relaxed text-muted">{t("rental.marketNote")}</p>
    </Section>
  );
}

export function MoveInTable({ breakdown, locale }: { breakdown: ReturnType<typeof moveInBreakdown>; locale: string }) {
  const t = useT();
  if (breakdown.lines.length === 0) return null;
  const label = (l: (typeof breakdown.lines)[number]) => {
    if (l.key === "charge") return l.label ?? "";
    if (l.key === "advance_rent") {
      const first = !breakdown.lines.some((x) => x.key === "first_rent");
      return t(first ? "moveIn.advance_rent_incl" : l.months === 1 ? "moveIn.advance_rent_one" : "moveIn.advance_rent", { months: l.months ?? 0 });
    }
    return t(`moveIn.${l.key}`);
  };
  return (
    <dl className="divide-y divide-border rounded-lg border border-border px-4">
      {breakdown.lines.map((l, i) => (
        <div key={i} className="flex items-baseline justify-between gap-4 py-2">
          <dt className="text-sm text-ink-2">{label(l)}</dt>
          <dd className="text-sm font-medium text-ink tabular-nums">{formatMoney(l.amount, breakdown.currency, locale)}</dd>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-4 py-3">
        <dt className="text-sm font-semibold text-ink">{t("moveIn.total")}</dt>
        <dd className="font-display text-lg font-semibold text-ink tabular-nums">{formatMoney(breakdown.total, breakdown.currency, locale)}</dd>
      </div>
    </dl>
  );
}

/* ------------------------------------------------------------------ */

function RentToOwnEditor({ terms, onChange, rent, currency }: { terms: RentToOwn; onChange: (t: RentToOwn) => void; rent: number | null; currency: string }) {
  const t = useT();
  const locale = useLocale();
  const id = useId();
  const creditMode = terms.credit.type === "full" ? "full" : terms.credit.monthly_amount !== undefined ? "amount" : "percent";
  const summary = rentToOwnSummary(rent, terms);
  const money = (n: number) => formatMoney(n, currency, locale);
  return (
    <Section title={t("rto.title")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-term`}>{t("rto.term")}</Label>
          <Input id={`${id}-term`} type="number" min={1} max={240} value={terms.term_months || ""} onChange={(e) => onChange({ ...terms, term_months: toNumber(e.target.value) ?? 0 })} />
        </div>
        <div>
          <Label htmlFor={`${id}-price`}>{t("rto.price")}</Label>
          <MoneyInput id={`${id}-price`} currency={currency} value={terms.purchase_price || null} onChange={(n) => onChange({ ...terms, purchase_price: n ?? 0 })} />
        </div>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink-2">{t("rto.credit")}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {(["full", "percent", "amount"] as const).map((m) => (
            <label
              key={m}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm",
                creditMode === m ? "border-brand-500 bg-brand-50 text-ink" : "border-border text-ink-2",
              )}
            >
              <input
                type="radio"
                name={`${id}-credit`}
                checked={creditMode === m}
                onChange={() =>
                  onChange({
                    ...terms,
                    credit: m === "full" ? { type: "full" } : m === "percent" ? { type: "partial", percent: terms.credit.percent ?? 50 } : { type: "partial", monthly_amount: terms.credit.monthly_amount ?? 0 },
                  })
                }
              />
              {t(`rto.credit.${m}`)}
            </label>
          ))}
        </div>
        {creditMode === "percent" ? (
          <div className="mt-3 w-40">
            <Label htmlFor={`${id}-pct`}>{t("rto.percent")}</Label>
            <Input id={`${id}-pct`} type="number" min={0} max={100} value={terms.credit.percent ?? ""} onChange={(e) => onChange({ ...terms, credit: { type: "partial", percent: toNumber(e.target.value) ?? undefined } })} />
          </div>
        ) : null}
        {creditMode === "amount" ? (
          <div className="mt-3 w-48">
            <Label htmlFor={`${id}-amt`}>{t("rto.amount")}</Label>
            <MoneyInput id={`${id}-amt`} currency={currency} value={terms.credit.monthly_amount ?? null} onChange={(n) => onChange({ ...terms, credit: { type: "partial", monthly_amount: n ?? 0 } })} />
          </div>
        ) : null}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-fee`} hint={t("common.optional")}>{t("rto.optionFee")}</Label>
          <MoneyInput id={`${id}-fee`} currency={currency} value={terms.option_fee ?? null} onChange={(n) => onChange({ ...terms, option_fee: n ?? undefined })} />
        </div>
        {terms.option_fee ? (
          <label className="flex items-center gap-2 self-end pb-3 text-sm text-ink-2">
            <input type="checkbox" checked={terms.option_fee_credited === true} onChange={(e) => onChange({ ...terms, option_fee_credited: e.target.checked })} />
            {t("rto.optionFeeCredited")}
          </label>
        ) : null}
      </div>
      <div>
        <Label htmlFor={`${id}-cond`}>{t("rto.conditions")}</Label>
        <Textarea id={`${id}-cond`} value={terms.conditions ?? ""} maxLength={2000} placeholder={t("rto.conditionsPlaceholder")} onChange={(e) => onChange({ ...terms, conditions: e.target.value })} />
      </div>
      {summary.problems.length === 0 ? (
        <dl className="divide-y divide-border rounded-lg border border-border px-4 text-sm">
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{t("rto.monthlyRent")}</dt><dd className="font-medium">{money(summary.monthly_rent)}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{t("rto.monthlyCredit")}</dt><dd className="font-medium">{money(summary.monthly_credit)}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-2">{t("rto.totalCredit", { months: summary.term_months })}</dt><dd className="font-medium">{money(summary.total_credit)}</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt className="font-semibold text-ink">{t("rto.remaining")}</dt><dd className="font-display text-lg font-semibold">{money(summary.remaining_balance)}</dd></div>
        </dl>
      ) : (
        <ul className="space-y-1 text-sm text-danger">
          {summary.problems.map((p) => (
            <li key={p}>{t(p)}</li>
          ))}
        </ul>
      )}
      <p className="flex items-start gap-2 rounded-lg bg-paper-2 p-3 text-xs leading-relaxed text-ink-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
        {t("rto.review")}
      </p>
    </Section>
  );
}

/* ------------------------------------------------------------------ */

export function ConfirmationsPanel({
  confirmations,
  onRespond,
}: {
  confirmations: Confirmation[];
  /** The owner's answer or confirmation for one question. */
  onRespond: (c: Confirmation) => void;
}) {
  const t = useT();
  const visible = confirmations.filter((c) => !c.key.startsWith("amenity_absent:"));
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  if (visible.length === 0) return null;
  return (
    <Section title={t("confirm.title")} hint={t("confirm.hint")}>
      {visible.map((c) => {
        const question = c.question ?? t(c.message, c.params);
        const draft = drafts[c.key] ?? c.answer ?? "";
        return (
          <div key={c.key} className={cn("rounded-lg border p-4", c.status === "confirmed" ? "border-border" : "border-danger/40 bg-danger/5")}>
            <p className="text-sm font-medium text-ink">{question}</p>
            <p className="mt-1 text-xs text-muted">{t(`confirm.status.${c.status}`)}</p>
            {c.status === "confirmed" ? (
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm text-ink-2">
                  <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
                  {c.answer}
                </p>
                <Button type="button" variant="ghost" size="sm" onClick={() => onRespond({ ...c, status: "answered" })}>
                  {t("confirm.change")}
                </Button>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <Textarea
                  aria-label={t("confirm.answer")}
                  placeholder={t("confirm.answer")}
                  value={draft}
                  maxLength={1000}
                  className="min-h-16"
                  onChange={(e) => setDrafts((d) => ({ ...d, [c.key]: e.target.value }))}
                />
                {c.status === "answered" && draft === c.answer ? (
                  <p className="text-xs text-muted">{t("confirm.reviewHint")}</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!draft.trim() || draft === c.answer}
                    onClick={() => onRespond({ ...c, question, answer: draft.trim(), status: "answered" })}
                  >
                    {t("confirm.saveAnswer")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={c.status !== "answered" || draft !== c.answer}
                    onClick={() => onRespond({ ...c, question, status: "confirmed" })}
                  >
                    {t("confirm.confirm")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </Section>
  );
}

/* ------------------------------------------------------------------ */

export interface DetailsEditorProps {
  value: DetailsValue;
  onChange: (next: DetailsValue) => void;
  mode: string;
  rent: number | null;
  onRentChange: (n: number | null) => void;
  /** Amenities as evaluated (includes ones Zouza found in the owner's text). */
  amenities: Amenity[];
}

/** Other details, amenities, rental conditions, occupancy and rent-to-own, in that order. */
export function DetailsEditor({ value, onChange, mode, rent, onRentChange, amenities }: DetailsEditorProps) {
  const t = useT();
  const id = useId();
  const rental = mode === "rent" || mode === "stay" || mode === "live";
  const patch = (p: Partial<DetailsValue>) => onChange({ ...value, ...p });
  return (
    <div className="space-y-6">
      <AmenitiesEditor
        amenities={amenities}
        currency={value.currency}
        onChange={(next) => patch({ amenities: next })}
        onDismiss={(kind) =>
          patch({
            responses: [
              ...value.responses.filter((r) => r.key !== `amenity_absent:${kind}`),
              { key: `amenity_absent:${kind}`, message: "confirm.generic", status: "confirmed", answer: "-", created_at: new Date().toISOString() },
            ],
          })
        }
      />

      <Section title={t("otherDetails.title")} hint={t("otherDetails.hint")}>
        <Textarea
          aria-label={t("otherDetails.title")}
          value={value.other_details}
          maxLength={4000}
          placeholder={t("otherDetails.placeholder")}
          onChange={(e) => patch({ other_details: e.target.value })}
        />
      </Section>

      {rental ? <RentalEditor value={value} onChange={patch} rent={rent} onRentChange={onRentChange} /> : null}

      {rental ? (
        <Section title={t("occupancy.title")} hint={t("occupancy.hint")}>
          <div className={cn("w-48 rounded-lg", !value.max_occupants && "ring-2 ring-danger/40")}>
            <Label htmlFor={`${id}-occ`}>{t("occupancy.label")}</Label>
            <Input
              id={`${id}-occ`}
              type="number"
              min={1}
              max={50}
              value={value.max_occupants ?? ""}
              onChange={(e) => {
                const n = toNumber(e.target.value);
                patch({ max_occupants: n && n >= 1 ? Math.min(50, Math.round(n)) : null });
              }}
            />
          </div>
        </Section>
      ) : null}

      {mode === "rent" && value.rent_to_own ? (
        <RentToOwnEditor terms={value.rent_to_own} onChange={(rto) => patch({ rent_to_own: rto })} rent={rent} currency={value.currency} />
      ) : null}
    </div>
  );
}
