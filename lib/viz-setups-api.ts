import { NextResponse } from "next/server";

import type { SetupError } from "@/lib/viz-setups";
import { VIZ_SETUP_MAX_COUNT, VIZ_SETUP_MAX_TOTAL_BYTES } from "@/lib/viz-setups-limits";
import type { SetupRow } from "@/lib/viz-setups-store";

// Shared by the saved-setups routes: how a row is shown to its owner, how an
// error is answered, and how a request body is read.

export interface SetupDto {
  id: string;
  engine: string;
  name: string;
  config: Record<string, unknown>;
  sizeBytes: number;
  shareToken: string | null;
  updatedAt: string;
}

export const toDto = (row: SetupRow): SetupDto => ({
  id: row.id,
  engine: row.engine,
  name: row.name,
  config: row.config,
  sizeBytes: row.sizeBytes,
  shareToken: row.shareToken,
  updatedAt: row.updatedAt.toISOString(),
});

export const usageOf = (rows: readonly Pick<SetupRow, "sizeBytes">[]) => ({
  count: rows.length,
  maxCount: VIZ_SETUP_MAX_COUNT,
  bytes: rows.reduce((sum, row) => sum + row.sizeBytes, 0),
  maxBytes: VIZ_SETUP_MAX_TOTAL_BYTES,
});

const STATUS: Record<SetupError, number> = {
  bad_engine: 400,
  bad_name: 400,
  bad_config: 400,
  config_too_large: 413,
  setup_limit: 409,
  storage_limit: 409,
  not_found: 404,
};

export const failure = (error: SetupError) => NextResponse.json({ error }, { status: STATUS[error] });
export const unauthenticated = () => NextResponse.json({ error: "unauthenticated" }, { status: 401 });
export const unavailable = () => NextResponse.json({ error: "unavailable" }, { status: 503 });

// Request bodies are small by construction: a config is at most 8 KB.
const MAX_BODY_BYTES = 16 * 1024;

/** The JSON object in a request body, or null for anything else (wrong type, too big, not JSON). */
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
