"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";

import { Notice } from "@/components/ui/notice";
import { MAX_CONFIG_BYTES } from "@/lib/viz-playground/limits";
import { kilobytes } from "@/lib/viz-setups-limits";

interface Summary {
  usage: { count: number; maxCount: number; bytes: number; maxBytes: number };
  shared: number;
}

/**
 * The saved playground setups in the Data section of the account page: how
 * many there are, how much of the allowance they use, and a way to delete them
 * all. The allowance is small on purpose (see lib/viz-setups-limits.ts) and the
 * page says so.
 */
export function SetupsData({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("visualizations.setupsData");
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | ({ status: "ready" } & Summary)>({ status: "loading" });
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<"" | "done" | "error">("");
  const headingId = useId();

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/viz-setups", { cache: "no-store" });
      if (!response.ok) throw new Error("list failed");
      const data = (await response.json()) as { usage?: Summary["usage"]; setups?: { shared?: boolean }[] };
      if (!data.usage || !Array.isArray(data.setups)) throw new Error("bad list");
      setState({ status: "ready", usage: data.usage, shared: data.setups.filter((s) => s.shared).length });
    } catch {
      setState({ status: "error" });
    }
  }, []);

  useEffect(() => {
    if (signedIn) void refresh();
  }, [signedIn, refresh]);

  if (!signedIn) return <p className="text-sm text-muted-foreground">{t("signIn")}</p>;

  async function deleteAll() {
    setMessage("");
    try {
      const response = await fetch("/api/viz-setups", { method: "DELETE" });
      if (!response.ok) throw new Error("delete failed");
      setConfirming(false);
      setMessage("done");
    } catch {
      setMessage("error");
    }
    await refresh();
  }

  const ready = state.status === "ready" ? state : null;
  return (
    <div className="ui-flat space-y-4 rounded-lg border border-border bg-card p-4" aria-labelledby={headingId} role="group">
      <div>
        <h3 id={headingId} className="font-semibold text-foreground">{t("title")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t("description")}</p>
      </div>
      {state.status === "error" ? <Notice tone="danger" role="alert">{t("error")}</Notice> : null}
      {ready ? (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t("count")}</dt>
            <dd className="tabular-nums">{t("countValue", { count: ready.usage.count, max: ready.usage.maxCount })}</dd>
            <dt className="text-muted-foreground">{t("size")}</dt>
            <dd className="tabular-nums">{t("sizeValue", { used: kilobytes(ready.usage.bytes), limit: kilobytes(ready.usage.maxBytes) })}</dd>
            <dt className="text-muted-foreground">{t("shared")}</dt>
            <dd className="tabular-nums">{ready.shared}</dd>
          </dl>
          <p className="text-xs text-muted-foreground">
            {t("limits", { max: ready.usage.maxCount, limit: kilobytes(ready.usage.maxBytes), each: MAX_CONFIG_BYTES / 1024 })}
          </p>
          {ready.usage.count === 0 ? <p className="text-sm text-muted-foreground">{t("empty")}</p> : null}
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("deleteAll")}>
              <span className="text-sm">{t("deleteConfirm", { count: ready.usage.count })}</span>
              <button type="button" onClick={() => void deleteAll()} className="ui-key min-h-11 rounded-md border border-danger-border bg-danger-bg px-4 text-sm font-medium">{t("deleteYes")}</button>
              <button type="button" onClick={() => setConfirming(false)} className="ui-key min-h-11 rounded-md border border-border-strong px-4 text-sm font-medium hover:bg-muted">{t("cancel")}</button>
            </div>
          ) : (
            <button
              type="button"
              disabled={ready.usage.count === 0}
              onClick={() => { setMessage(""); setConfirming(true); }}
              className="ui-key min-h-11 rounded-md border border-border-strong px-4 text-sm font-medium hover:bg-muted disabled:opacity-50"
            >
              {t("deleteAll")}
            </button>
          )}
        </>
      ) : null}
      <p role="status" className="min-h-5 text-sm text-muted-foreground">{message === "done" ? t("done") : ""}</p>
      {message === "error" ? <Notice tone="danger" role="alert">{t("error")}</Notice> : null}
    </div>
  );
}
