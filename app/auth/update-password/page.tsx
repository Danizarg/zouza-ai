"use client";

import { useT } from "@/lib/i18n/client";
import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Where a password-reset link lands once `/auth/callback` has turned it into a session. */
export default function UpdatePasswordPage() {
  const router = useRouter();
  const t = useT();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<
    "checking" | "ready" | "no-session" | "saving" | "error"
  >(isSupabaseConfigured() ? "checking" : "ready");
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) setStatus(data.user ? "ready" : "no-session");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("auth.mismatch");
      setStatus("error");
      return;
    }
    setStatus("saving");
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setError(error.message);
        setStatus("error");
        return;
      }
    }
    router.push("/dashboard");
    router.refresh();
  }

  if (status === "no-session") {
    return (
      <AuthCard
        title={t("auth.resetNeeded")}
        subtitle={t("auth.resetNeededText")}
        footer={
          <Link
            href="/auth/forgot-password"
            className="font-medium text-brand-600 hover:text-brand-700"
          >
            {t("auth.sendNewReset")}
          </Link>
        }
      >
        <p className="text-sm text-muted">{t("auth.linkMaybeExpired")}</p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t("auth.resetTitle")}
      subtitle={t(isSupabaseConfigured() ? "auth.min8" : "auth.demoNoSave")}
      footer={
        <Link href="/auth/sign-in" className="font-medium text-brand-600 hover:text-brand-700">
          {t("auth.backToSignIn")}
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="password">{t("auth.newPassword")}</Label>
          <Input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="confirm">{t("auth.repeat")}</Label>
          <Input
            id="confirm"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        {status === "error" ? (
          <p role="alert" className="text-sm text-danger">
            {error === "auth.mismatch" ? t(error) : error}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={status === "checking" || status === "saving"}
          className="w-full"
        >
          {t(status === "saving" ? "auth.saving" : "auth.savePassword")}
        </Button>
      </form>
    </AuthCard>
  );
}
