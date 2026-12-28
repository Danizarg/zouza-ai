"use client";

import { Button, buttonClasses } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { EmailOtpType } from "@supabase/supabase-js";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

/**
 * Where links in Zouza's emails land. The link is on our own domain, and it is used up by pressing
 * the button, not by opening the page: mail scanners open links before people do.
 * `back` is where the request came from; only our own paths and the app are followed.
 */
function Confirm() {
  const t = useT();
  const params = useSearchParams();
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  const token = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const recovery = type === "recovery";
  const back = params.get("back") ?? "";
  const fromApp = back.startsWith("zouza://");
  const next = recovery ? "/auth/update-password" : ownPath(back);

  async function confirm() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !token || !type) return setState("failed");
    setState("busy");
    const { error } = await supabase.auth.verifyOtp({ token_hash: token, type });
    if (error) return setState("failed");
    if (fromApp && !recovery) return setState("done");
    window.location.assign(next);
  }

  if (state === "done") {
    return (
      <Card title={t("auth.confirmed")} text={t("auth.confirmedApp")}>
        <a href="zouza://" className={buttonClasses("primary", "lg")}>{t("auth.openApp")}</a>
      </Card>
    );
  }
  if (state === "failed" || !token || !type) {
    return (
      <Card title={t("auth.linkExpired")} text={t("auth.linkExpiredText")}>
        <Link href={recovery ? "/auth/forgot-password" : "/auth/sign-in"} className={buttonClasses("primary", "lg")}>{t(recovery ? "auth.newLink" : "auth.toSignIn")}</Link>
      </Card>
    );
  }
  return (
    <Card title={t(recovery ? "auth.resetTitle" : "auth.confirmTitle")} text={t(recovery ? "auth.resetText" : "auth.confirmText")}>
      <Button size="lg" onClick={() => void confirm()} disabled={state === "busy"}>{t(recovery ? "auth.resetButton" : "auth.confirmButton")}</Button>
    </Card>
  );
}

function ownPath(back: string): string {
  try {
    const url = new URL(back, window.location.origin);
    const path = url.searchParams.get("next") ?? "/dashboard";
    return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

function Card({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="container-page flex max-w-md flex-col items-center gap-4 py-20 text-center">
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      <p className="text-ink-2">{text}</p>
      {children}
    </div>
  );
}

export default function ConfirmPage() {
  return (
    <Suspense>
      <Confirm />
    </Suspense>
  );
}
