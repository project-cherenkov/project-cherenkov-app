"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/routing";
import { MAX_CONFIG_BYTES } from "@/lib/viz-playground/limits";
import { kilobytes, VIZ_SETUP_NAME_MAX } from "@/lib/viz-setups-limits";
import type { SavedSetup, SetupUsage } from "./use-saved-setups";

// Saving and sharing, for signed-in students. Signed-out students see one line
// that says the feature exists. Every result of an action is announced once by
// the playground's polite status line (`announce`); a refusal is also shown here.

export interface SavedSetupsProps {
  signedIn: boolean;
  loadFailed: boolean;
  usage: SetupUsage | null;
  /** The saved setup the current values came from, if any. */
  base: SavedSetup | null;
  /** Whether the values on screen differ from what was loaded; "Save changes" needs it. */
  edited: boolean;
  onSaveNew: (name: string) => Promise<string | null>;
  onSaveChanges: () => Promise<string | null>;
  onRename: (name: string) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
  onShare: (shared: boolean) => Promise<string | null>;
  announce: (message: string) => void;
}

export function SavedSetups(props: SavedSetupsProps) {
  const t = useTranslations("visualizations.playground.setups");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!props.signedIn) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("signIn")}{" "}
        <Link href="/login" className="font-medium text-brand underline-offset-4 hover:underline">
          {t("signInLink")}
        </Link>
      </p>
    );
  }

  const message = (code: string) =>
    t(`errors.${code}` as never, { max: props.usage?.maxCount ?? 0, limit: kilobytes(props.usage?.maxBytes ?? 0), kb: MAX_CONFIG_BYTES / 1024 } as never);

  async function run(action: () => Promise<string | null>, done: string, after?: () => void) {
    setBusy(true);
    setError(null);
    const failed = await action();
    setBusy(false);
    if (failed) {
      setError(message(failed));
      return;
    }
    props.announce(done);
    after?.();
  }

  const base = props.base;
  const shareUrl = base?.shareToken ? `${window.location.origin}${window.location.pathname}?setup=${base.shareToken}` : null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-foreground">{t("heading")}</h3>
      {props.loadFailed ? <p className="text-sm text-danger">{t("loadError")}</p> : null}

      <Field label={t("nameLabel")}>
        {(field) => (
          <Input {...field} value={name} maxLength={VIZ_SETUP_NAME_MAX} onChange={(event) => setName(event.target.value)} />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={busy || name.trim() === ""}
          onClick={() => void run(() => props.onSaveNew(name), t("saved", { name: name.trim() }), () => setName(""))}
        >
          {t("saveNew")}
        </Button>
        {base ? (
          <>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy || !props.edited}
              onClick={() => void run(props.onSaveChanges, t("updated", { name: base.name }))}
            >
              {t("saveChanges")}
            </Button>
            {/* The name field above names a new setup or renames this one. */}
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy || name.trim() === "" || name.trim() === base.name}
              onClick={() => void run(() => props.onRename(name), t("renamed", { name: name.trim() }), () => setName(""))}
            >
              {t("rename")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              disabled={busy}
              onClick={() => void run(props.onDelete, t("deleted", { name: base.name }))}
            >
              {t("delete")}
            </Button>
          </>
        ) : null}
      </div>

      {base ? (
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-sm font-medium text-foreground">{t("shareHeading", { name: base.name })}</p>
          <p className="text-xs text-muted-foreground">{t("shareNote")}</p>
          {shareUrl ? (
            <>
              <Field label={t("shareLink")}>{(field) => <Input {...field} readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} />}</Field>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() =>
                    void navigator.clipboard.writeText(shareUrl).then(
                      () => props.announce(t("shareCopied")),
                      () => props.announce(t("shareCopyFailed")),
                    )
                  }
                >
                  {t("shareCopy")}
                </Button>
                <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void run(() => props.onShare(false), t("shareStopped"))}>
                  {t("shareStop")}
                </Button>
              </div>
            </>
          ) : (
            <Button type="button" variant="outline" className="min-h-11" disabled={busy || props.edited} onClick={() => void run(() => props.onShare(true), t("shareCreated"))}>
              {t("shareCreate")}
            </Button>
          )}
          {!shareUrl && props.edited ? <p className="text-xs text-muted-foreground">{t("saveFirst")}</p> : null}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{t("saveFirstToShare")}</p>
      )}

      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      {props.usage ? (
        <p className="text-xs tabular-nums text-muted-foreground">
          {t("usage", {
            count: props.usage.count,
            max: props.usage.maxCount,
            used: kilobytes(props.usage.bytes),
            limit: kilobytes(props.usage.maxBytes),
          })}
        </p>
      ) : null}
    </div>
  );
}
