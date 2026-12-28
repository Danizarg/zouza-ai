"use client";

import { useT } from "@/lib/i18n/client";
import { submitContact } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";

/** The value sent stays English; the label follows the visitor's language. */
const REASONS = [
  ["I want to rent", "contact.wantRent"],
  ["I want to list a property", "contact.wantList"],
  ["I want to sell", "contact.wantSell"],
  ["I want to buy", "contact.wantBuy"],
  ["Partnership", "contact.partnership"],
  ["Support", "contact.support"],
];

export function ContactForm() {
  const t = useT();
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    const result = await submitContact({
      reason: String(data.get("reason") ?? ""),
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? ""),
      message: String(data.get("message") ?? ""),
    });
    if (result.ok) {
      setStatus("done");
      form.reset();
    } else {
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50 p-6">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden />
        <div>
          <p className="font-medium text-ink">{t("contact.messageSent")}</p>
          <p className="mt-1 text-sm text-ink-2">{t("contact.thanks")}</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <Label htmlFor="reason">{t("contact.helpWith")}</Label>
        <Select id="reason" name="reason" required defaultValue="">
          <option value="" disabled>{t("safety.chooseReason")}</option>
          {REASONS.map(([value, label]) => (
            <option key={value} value={value}>{t(label)}</option>
          ))}
        </Select>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="name">{t("contact.name")}</Label>
          <Input id="name" name="name" required minLength={2} />
        </div>
        <div>
          <Label htmlFor="email">{t("verify.field.email")}</Label>
          <Input id="email" name="email" type="email" required />
        </div>
      </div>
      <div>
        <Label htmlFor="message">{t("messages.message")}</Label>
        <Textarea id="message" name="message" required minLength={10} className="min-h-36" />
      </div>
      {status === "error" ? (
        <p className="text-sm text-brand-700">{t("errors.tryAgain")}</p>
      ) : null}
      <Button type="submit" disabled={status === "sending"} className="w-full sm:w-auto">
        {t(status === "sending" ? "contact.sending" : "contact.sendMessage")}
      </Button>
    </form>
  );
}
