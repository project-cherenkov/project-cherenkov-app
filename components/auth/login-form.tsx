"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { signIn } from "@/lib/auth-client";
import { GoogleIcon } from "@/components/auth/google-icon";
import { GitHubIcon } from "@/components/auth/github-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { authCodeKey, classifyAuthError, classifyCallbackError } from "@/lib/auth-error-messages";
import { isSafeReturnTo } from "@/lib/safe-redirect";

export interface LoginFormProps {
  // Server-computed (GOOGLE_CLIENT_ID isn't a NEXT_PUBLIC_* var, so this
  // Client Component can't read it itself) — same graceful-degradation
  // pattern already used for Keystatic's GitHub OAuth.
  googleEnabled: boolean;
  githubEnabled?: boolean;
  // Server-computed like googleEnabled: the "Forgot password?" link only shows
  // when the deployment can actually send the reset email (see lib/email.ts).
  resetEnabled?: boolean;
}

// Failure handling: Better Auth's own per-field error
// is surfaced inline, verbatim, when the server actually returns one.
// Beyond that, this handles the two failure modes that previously showed nothing at
// all: a thrown (not returned) exception from either sign-in call, and a
// failed social OAuth round trip — see lib/auth-error-messages.ts for why
// each is classified into a specific, translated message rather than one
// generic fallback.
export function LoginForm({ googleEnabled, githubEnabled = false, resetEnabled = false }: LoginFormProps) {
  const t = useTranslations("auth.login");
  const tErrors = useTranslations("auth.errors");
  const tCodes = useTranslations("auth.codes");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [pendingProvider, setPendingProvider] = useState<"google" | "github" | null>(null);

  // Covers the OAuth round-trip failure mode: the browser left for Google
  // and came back with `?error=...` on the URL — either the user declined
  // consent, or Better Auth's callback handler rejected the result (e.g.
  // this Google account's email is already registered via email/password).
  // Only meant to catch an error already present when the page loads, not
  // to react to every later search-param change.
  useEffect(() => {
    const errorParam = searchParams.get("error");
    if (!errorParam) return;
    const reason = classifyCallbackError(errorParam);
    console.error("[auth] social OAuth callback failed", {
      errorParam,
      reason,
    });
    setError(tErrors(reason));
    router.replace(pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await signIn.email({ email, password });
        if (result.error) {
          const codeKey = authCodeKey(result.error.code);
          setError(codeKey ? tCodes(codeKey) : (result.error.message ?? t("genericError")));
          return;
        }
        router.push(nextPath && isSafeReturnTo(nextPath) ? nextPath : "/planner");
      } catch (err) {
        // The request never got a structured response to read a per-field
        // error out of at all — e.g. offline, or the deployment's own API
        // route unreachable. Better Auth's own message above still takes
        // priority; this only fires when there wasn't one to show.
        const reason = classifyAuthError(err);
        console.error("[auth] Email/password sign-in request failed", {
          reason,
          err,
        });
        setError(tErrors(reason));
      }
    });
  }

  async function handleSocial(provider: "google" | "github") {
    setError(null);
    setPendingProvider(provider);
    try {
      const result = await signIn.social({
        provider,
        callbackURL: nextPath && isSafeReturnTo(nextPath) ? nextPath : `/${locale}/planner`,
      });
      // A successful call redirects the browser to the provider before this
      // promise ever resolves — reaching here with an error means our own
      // server rejected the request before any redirect happened at all
      // (the failure mode the bare `void signIn.social(...)` used to
      // swallow completely).
      if (result?.error) {
        const reason = classifyAuthError(result.error);
        console.error(`[auth] ${provider} social sign-in was rejected by our API`, {
          reason,
          result,
        });
        setError(tErrors(reason));
        setPendingProvider(null);
      }
    } catch (err) {
      const reason = classifyAuthError(err);
      console.error(`[auth] ${provider} social sign-in crashed before redirect`, {
        reason,
        err,
      });
      setError(tErrors(reason));
      setPendingProvider(null);
    }
  }

  return (
    <div className="pt-8">
      <h1 className="font-pixel mb-6 text-2xl font-semibold text-foreground">
        {t("welcome")}
      </h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          {t("emailLabel")}
          <Input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="flex items-baseline justify-between gap-3">
            {t("passwordLabel")}
            {resetEnabled ? (
              <Link
                href="/forgot-password"
                className="inline-flex min-h-6 items-center text-sm text-brand underline underline-offset-4"
              >
                {t("forgotLink")}
              </Link>
            ) : null}
          </span>
          <PasswordInput
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {isPending ? t("submitting") : t("submit")}
        </Button>
      </form>

      {googleEnabled || githubEnabled ? (
        <div className="mt-4 flex flex-col gap-3">
          <p className="label-code text-center">
            {t("orDivider")}
          </p>
          {googleEnabled ? <Button
            variant="outline"
            type="button"
            onClick={() => handleSocial("google")}
            disabled={pendingProvider !== null}
            aria-busy={pendingProvider === "google"}
          >
            <GoogleIcon />
            {t("googleButton")}
          </Button> : null}
          {githubEnabled ? <Button
            variant="outline"
            type="button"
            onClick={() => handleSocial("github")}
            disabled={pendingProvider !== null}
            aria-busy={pendingProvider === "github"}
          >
            <GitHubIcon />
            {t("githubButton")}
          </Button> : null}
        </div>
      ) : null}

      <p className="mt-6 text-sm text-foreground/75">
        {t("noAccount")}{" "}
        <Link
          href="/signup"
          className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4"
        >
          {t("signupLink")}
        </Link>
      </p>
    </div>
  );
}
