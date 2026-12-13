"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { signUp, signIn } from "@/lib/auth-client";
import { GoogleIcon } from "@/components/auth/google-icon";
import { GitHubIcon } from "@/components/auth/github-icon";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { authCodeKey, classifyAuthError, classifyCallbackError } from "@/lib/auth-error-messages";
import { isSafeReturnTo } from "@/lib/safe-redirect";

// Better Auth's default minimum; the server stays the authority, this only
// tells the person the rule before they hit it.
const MIN_PASSWORD_LENGTH = 8;

export interface SignupFormProps {
  googleEnabled: boolean;
  githubEnabled?: boolean;
}

// See lib/auth-error-messages.ts for why sign-in failures are
// classified into a specific, translated message rather than one generic
// fallback — this mirrors login-form.tsx's handling exactly, since
// sign-up and sign-in via a social provider are the same underlying call.
export function SignupForm({ googleEnabled, githubEnabled = false }: SignupFormProps) {
  const t = useTranslations("auth.signup");
  const tErrors = useTranslations("auth.errors");
  const tCodes = useTranslations("auth.codes");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordTouched, setPasswordTouched] = useState(false);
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
        // The new account is signed in straight away, and the
        // verification email (sent by the server when email is configured) lands
        // on the locale-prefixed confirmation page. Verification gates privileged
        // features only, so there is no "check your inbox" wall here.
        const result = await signUp.email({ email, password, name, callbackURL: `/${locale}/email-verified` });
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
        console.error("[auth] Email/password sign-up request failed", {
          reason,
          err,
        });
        setError(tErrors(reason));
      }
    });
  }

  async function handleSocial(provider: "google" | "github") {
    // Sign-up and sign-in via a social provider are the same Better Auth call —
    // signIn.social() creates the account on first use.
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
        console.error(`[auth] ${provider} social sign-up was rejected by our API`, {
          reason,
          result,
        });
        setError(tErrors(reason));
        setPendingProvider(null);
      }
    } catch (err) {
      const reason = classifyAuthError(err);
      console.error(`[auth] ${provider} social sign-up crashed before redirect`, {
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
        <Field label={t("nameLabel")}>
          {(control) => (
            <Input
              {...control}
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          )}
        </Field>
        <Field label={t("emailLabel")}>
          {(control) => (
            <Input
              {...control}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          )}
        </Field>
        {/* The rule is visible before typing and tied to the field; the error
            appears on blur (inline validation), not on every keystroke. */}
        <Field
          label={t("passwordLabel")}
          hint={t("passwordHint", { min: MIN_PASSWORD_LENGTH })}
          error={
            passwordTouched && password.length > 0 && password.length < MIN_PASSWORD_LENGTH
              ? t("passwordTooShort", { min: MIN_PASSWORD_LENGTH })
              : undefined
          }
        >
          {(control) => (
            <PasswordInput
              {...control}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onBlur={() => setPasswordTouched(true)}
              minLength={MIN_PASSWORD_LENGTH}
              required
            />
          )}
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {t("consent.prefix")}
          <Link href="/terms" className="underline underline-offset-2">
            {t("consent.terms")}
          </Link>
          {t("consent.and")}
          <Link href="/privacy" className="underline underline-offset-2">
            {t("consent.privacy")}
          </Link>
          {t("consent.suffix")}
        </p>
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {isPending ? t("submitting") : t("submit")}
        </Button>
      </form>

      {googleEnabled || githubEnabled ? (
        <div className="mt-4 flex flex-col gap-3">
          <p className="text-center text-xs uppercase tracking-wide text-muted-foreground">
            {t("orDivider")}
          </p>
          {googleEnabled ? <Button
            variant="outline"
            type="button"
            onClick={() => handleSocial("google")}
            disabled={pendingProvider !== null}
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
        {t("hasAccount")}{" "}
        <Link href="/login" className="underline">
          {t("loginLink")}
        </Link>
      </p>
    </div>
  );
}
