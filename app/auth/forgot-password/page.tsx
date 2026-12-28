"use client";

import { useT } from "@/lib/i18n/client";
import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export default function ForgotPasswordPage() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "sent">("idle");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      // The reset link returns through /auth/callback, which signs the visitor in and sends
      // them to the new-password form.
      await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/auth/update-password")}`,
      });
    }
    setStatus("sent");
  }

  return (
    <AuthCard
      title={t("auth.resetPassword")}
      subtitle={
        t(isSupabaseConfigured() ? "auth.emailResetLink" : "auth.demoNoEmail")
      }
      footer={
        <Link href="/auth/sign-in" className="font-medium text-brand-600 hover:text-brand-700">
          {t("auth.backToSignIn")}
        </Link>
      }
    >
      {status === "sent" ? (
        <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50 p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden />
          <p role="status" className="text-sm text-ink-2">
            {t("auth.resetSent", { email })}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">{t("verify.field.email")}</Label>
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={status === "loading"} className="w-full">
            {t(status === "loading" ? "contact.sending" : "auth.sendReset")}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
