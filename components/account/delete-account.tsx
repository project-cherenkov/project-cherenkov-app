"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { authCodeKey, classifyAuthError } from "@/lib/auth-error-messages";
import { Button } from "@/components/ui/button";
import { FrameStrip } from "@/components/ui/frame-strip";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";

// Self-serve deletion in two steps. Step 1 (here) asks for a confirmation
// email; for an account with a password it also asks for that password, so a
// borrowed signed-in browser cannot start it alone. Step 2 is the emailed link,
// which only works while signed in as the same account (Better Auth checks
// both). Rendered by the Account page only when email is configured.
export function DeleteAccount({
  email,
  hasPassword,
  username,
  index,
}: {
  email: string;
  hasPassword: boolean;
  username: string;
  /** The section number console shows in the strip ("07"). */
  index?: string;
}) {
  const t = useTranslations("account.delete");
  const tStrips = useTranslations("account.strips");
  const tCodes = useTranslations("auth.codes");
  const tErrors = useTranslations("auth.errors");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [typedName, setTypedName] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // The username has to be typed exactly, so a stray tap or a borrowed session
  // cannot start deletion. Compared after trimming the ends only: case and inner
  // spaces matter, because they are part of the name.
  const nameMatches = typedName.trim() === username.trim() && username.trim() !== "";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nameMatches) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await authClient.deleteUser({
          ...(hasPassword ? { password } : {}),
          callbackURL: `/${locale}/account-deleted`,
        });
        if (result.error) {
          const key = authCodeKey(result.error.code);
          setError(
            key
              ? tCodes(key)
              : classifyAuthError(result.error) === "rateLimited"
                ? tErrors("rateLimited")
                : (result.error.message ?? t("genericError")),
          );
          return;
        }
        setPassword("");
        setSent(true);
      } catch (err) {
        setError(classifyAuthError(err) === "network" ? tErrors("network") : t("genericError"));
      }
    });
  }

  return (
    <section className="ui-frame ui-unit ui-danger mt-8 rounded-lg border border-danger-border bg-card">
      <FrameStrip index={index} label={tStrips("danger")} lamp="danger" lampText={tStrips("irreversible")} />
      <div className="ui-frame-body p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-foreground">{t("title")}</h2>
      <p className="mt-1 text-sm text-foreground/75">{t("body")}</p>
      {sent ? (
        <p role="status" className="mt-4 text-sm text-foreground/75">
          {t("sent", { email })}
        </p>
      ) : !open ? (
        <Button type="button" variant="outline" className="mt-4" onClick={() => setOpen(true)}>
          {t("start")}
        </Button>
      ) : (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
          <p className="text-sm text-foreground/75">{t("confirmBody", { email })}</p>
          <label className="flex flex-col gap-1 text-sm">
            {t("usernameLabel", { username })}
            <Input
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={typedName}
              onChange={(event) => setTypedName(event.target.value)}
              aria-describedby="delete-username-help"
              required
            />
            <span id="delete-username-help" className="text-xs text-muted-foreground">
              {t("usernameHelp")}
            </span>
          </label>
          {hasPassword ? (
            <label className="flex flex-col gap-1 text-sm">
              {t("passwordLabel")}
              <PasswordInput
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={isPending || !nameMatches} aria-busy={isPending}>
              {isPending ? t("sending") : t("confirmButton")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setOpen(false);
                setPassword("");
                setTypedName("");
                setError(null);
              }}
            >
              {t("cancel")}
            </Button>
          </div>
        </form>
      )}
      </div>
    </section>
  );
}
