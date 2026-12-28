"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/field";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { describeWriteError } from "@/lib/supabase/errors";
import { Flag } from "lucide-react";
import { useId, useState } from "react";

/** The reasons the `reports` table accepts (migration 0007). */
const REASONS = [
  ["scam", "safety.scam"],
  ["offensive", "safety.offensive"],
  ["inappropriate_photos", "safety.photos"],
  ["wrong_info", "safety.wrong"],
  ["spam", "safety.spam"],
  ["other", "safety.other"],
] as const;

export function ReportButton({
  targetType,
  targetId,
  reporterId,
  label,
}: {
  targetType: "listing" | "user" | "message" | "review";
  targetId: string;
  reporterId: string;
  label?: string;
}) {
  const id = useId();
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const data = new FormData(e.currentTarget);
    setState("sending");
    setError("");
    const { error: insertError } = await supabase.from("reports").insert({
      reporter_id: reporterId,
      target_type: targetType,
      target_id: targetId,
      reason: String(data.get("reason")),
      details: String(data.get("details") ?? "").trim() || null,
    });
    if (insertError) {
      setError(describeWriteError(insertError, locale));
      setState("idle");
      return;
    }
    setState("done");
  }

  if (state === "done") {
    return (
      <p role="status" className="text-xs text-muted">
        {t("safety.reported")}
      </p>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
      >
        <Flag className="h-3.5 w-3.5" aria-hidden />
        {label ?? t("safety.report")}
      </button>
      {open ? (
        <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-paper-2 p-4">
          <div>
            <Label htmlFor={`${id}-reason`}>{t("safety.whatWrong")}</Label>
            <Select id={`${id}-reason`} name="reason" required defaultValue="">
              <option value="" disabled>
                {t("safety.chooseReason")}
              </option>
              {REASONS.map(([value, text]) => (
                <option key={value} value={value}>
                  {t(text)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${id}-details`} hint={t("contact.optional")}>
              {t("safety.details")}
            </Label>
            <Textarea id={`${id}-details`} name="details" maxLength={2000} />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="outline" disabled={state === "sending"}>
            {t(state === "sending" ? "contact.sending" : "safety.sendReport")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
