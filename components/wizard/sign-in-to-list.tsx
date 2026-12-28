import { T } from "@/components/t";
import { ZMark } from "@/components/brand/z-mark";
import { buttonClasses } from "@/components/ui/button";
import Link from "next/link";

const NEXT = encodeURIComponent("/list-with-ai");

/** Shown instead of the wizard to a signed-out visitor in Supabase mode. */
export function SignInToList() {
  return (
    <div className="container-page flex max-w-xl flex-col items-center py-16 text-center md:py-24">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
        <ZMark className="h-7 w-7" />
      </span>
      <h1 className="mt-6 text-2xl font-semibold text-ink sm:text-3xl">
        <T k="wizard.signInTitle" />
      </h1>
      <p className="mt-3 text-muted">
        <T k="wizard.signInText" />
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href={`/auth/sign-up?next=${NEXT}`} className={buttonClasses("primary", "lg")}>
          <T k="auth.createAccount" />
        </Link>
        <Link href={`/auth/sign-in?next=${NEXT}`} className={buttonClasses("outline", "lg")}>
          <T k="nav.signIn" />
        </Link>
      </div>
    </div>
  );
}
