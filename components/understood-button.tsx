"use client";

import { useEffect, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

import { ToggleChip } from "@/components/ui/toggle-chip";
import { Link, usePathname } from "@/i18n/routing";
import { useSession } from "@/lib/auth-client";
import { getUnderstood, setUnderstoodMark } from "@/lib/study-session-actions";

// The student's own "I understood this" flag (R4). Pages stay fully static and
// public, and the state is fetched after load. Deliberately separate from the
// mastery estimate: it records what the student says, and nothing here changes
// their plan or their estimate.
//
// The control reserves its slot from the first paint (a 2.5rem row), so
// resolving the session and the fetch never pushes the article down (content
// jumping). Signed-out readers see a one-line hint instead of nothing, so they
// learn the feature exists. The article page renders the control twice (under
// the intro and at the end); the copies stay in step through a window event.
const CHANGE_EVENT = "cherenkov-understood-changed";

type ChangeDetail = { kind: string; subject: string; slug: string; understood: boolean };

export function UnderstoodButton({
  kind,
  subject,
  slug,
  className = "mt-4",
}: {
  kind: "material" | "editorial";
  subject: string;
  slug: string;
  className?: string;
}) {
  const t = useTranslations("understood");
  const pathname = usePathname();
  const { data: session, isPending: sessionPending } = useSession();
  const signedIn = Boolean(session);
  const [understood, setUnderstood] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    getUnderstood({ kind, subject, slug }).then((result) => {
      if (!cancelled && result.ok) setUnderstood(result.understood);
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn, kind, subject, slug]);

  useEffect(() => {
    function onChange(event: Event) {
      const detail = (event as CustomEvent<ChangeDetail>).detail;
      if (detail && detail.kind === kind && detail.subject === subject && detail.slug === slug) {
        setUnderstood(detail.understood);
      }
    }
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => window.removeEventListener(CHANGE_EVENT, onChange);
  }, [kind, subject, slug]);

  function broadcast(value: boolean) {
    window.dispatchEvent(
      new CustomEvent<ChangeDetail>(CHANGE_EVENT, { detail: { kind, subject, slug, understood: value } }),
    );
  }

  function toggle() {
    const next = !understood;
    setFailed(false);
    setUnderstood(next); // optimistic; reverted below if the server says no
    broadcast(next);
    startTransition(async () => {
      const result = await setUnderstoodMark({ kind, subject, slug, understood: next });
      if (!result.ok) {
        setUnderstood(!next);
        broadcast(!next);
        setFailed(true);
      } else {
        setUnderstood(result.understood);
        broadcast(result.understood);
      }
    });
  }

  const resolving = sessionPending || (signedIn && understood === null);

  return (
    <div className={`${className} min-h-10`}>
      {resolving ? null : !signedIn ? (
        <p className="flex min-h-10 flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <span>{t("signInHint")}</span>
          <Link
            href={`/login?next=${encodeURIComponent(pathname)}`}
            className="font-medium text-brand underline underline-offset-4"
          >
            {t("signIn")}
          </Link>
        </p>
      ) : (
        <>
          <ToggleChip
            onClick={toggle}
            disabled={pending}
            selected={Boolean(understood)}
            className="gap-2"
          >
            <Check aria-hidden className={`h-4 w-4 ${understood ? "" : "opacity-40"}`} />
            {understood ? t("marked") : t("mark")}
          </ToggleChip>
          {failed ? (
            <p role="alert" className="mt-1 text-xs text-danger">
              {t("error")}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
