"use client";

import { useCallback, useEffect, useState } from "react";

export interface SavedSetup {
  id: string;
  engine: string;
  name: string;
  config: Record<string, unknown>;
  sizeBytes: number;
  shareToken: string | null;
  updatedAt: string;
}
export interface SetupUsage {
  count: number;
  maxCount: number;
  bytes: number;
  maxBytes: number;
}
export type SavedState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; setups: SavedSetup[]; usage: SetupUsage };

export type SaveResult = { ok: true; setup: SavedSetup } | { ok: false; error: string };

const isUsage = (v: unknown): v is SetupUsage => {
  if (typeof v !== "object" || v === null) return false;
  const u = v as Record<string, unknown>;
  return typeof u.count === "number" && typeof u.maxCount === "number" && typeof u.bytes === "number" && typeof u.maxBytes === "number";
};
const isSetup = (v: unknown): v is SavedSetup => {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return typeof s.id === "string" && typeof s.engine === "string" && typeof s.name === "string" && typeof s.config === "object" && s.config !== null && typeof s.sizeBytes === "number";
};

/** The signed-in student's saved setups for one engine, and what changes them. Nothing here runs when signed out. */
export function useSavedSetups(engine: string, enabled: boolean) {
  const [state, setState] = useState<SavedState>({ status: "idle" });

  const refresh = useCallback(async () => {
    setState((s) => (s.status === "ready" ? s : { status: "loading" }));
    try {
      const response = await fetch(`/api/viz-setups?engine=${encodeURIComponent(engine)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("list failed");
      const data = (await response.json()) as { setups?: unknown; usage?: unknown };
      if (!Array.isArray(data.setups) || !isUsage(data.usage)) throw new Error("bad list");
      setState({ status: "ready", setups: data.setups.filter(isSetup), usage: data.usage });
    } catch {
      setState({ status: "error" });
    }
  }, [engine]);

  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh]);

  async function send(url: string, method: string, body?: unknown): Promise<SaveResult | { ok: true; setup?: undefined }> {
    try {
      const response = await fetch(url, {
        method,
        headers: body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; setup?: unknown };
      if (!response.ok) return { ok: false, error: typeof data.error === "string" ? data.error : "unavailable" };
      await refresh();
      return isSetup(data.setup) ? { ok: true, setup: data.setup } : { ok: true };
    } catch {
      return { ok: false, error: "unavailable" };
    }
  }

  return {
    state,
    refresh,
    save: (name: string, config: unknown) => send("/api/viz-setups", "POST", { engine, name, config }) as Promise<SaveResult>,
    update: (id: string, patch: { name?: string; config?: unknown; shared?: boolean }) =>
      send(`/api/viz-setups/${id}`, "PATCH", patch) as Promise<SaveResult>,
    remove: (id: string) => send(`/api/viz-setups/${id}`, "DELETE"),
  };
}
