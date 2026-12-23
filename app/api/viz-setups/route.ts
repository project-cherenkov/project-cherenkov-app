import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth-guard";
import {
  checkSetupConfig,
  checkSetupRoom,
  cleanSetupName,
  isSavableEngine,
} from "@/lib/viz-setups";
import { deleteAllSetups, listSetups, withSetupLock } from "@/lib/viz-setups-store";
import { failure, readJsonObject, toDto, unauthenticated, unavailable, usageOf } from "@/lib/viz-setups-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// The signed-in student's saved setups and their usage. Pass ?engine= to get
// one engine's setups with their configurations; without it only the usage and
// a summary come back (that is what the account page needs).
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthenticated();
  const engine = new URL(request.url).searchParams.get("engine");
  try {
    const rows = await listSetups(user.id);
    const usage = usageOf(rows);
    if (engine === null) {
      return NextResponse.json({
        usage,
        setups: rows.map((row) => ({ id: row.id, engine: row.engine, name: row.name, sizeBytes: row.sizeBytes, shared: row.shareToken !== null })),
      });
    }
    return NextResponse.json({ usage, setups: rows.filter((row) => row.engine === engine).map(toDto) });
  } catch {
    return unavailable();
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthenticated();
  const body = await readJsonObject(request);
  if (!body) return failure("bad_config");
  if (!isSavableEngine(body.engine)) return failure("bad_engine");
  const name = cleanSetupName(body.name);
  if (!name) return failure("bad_name");
  const checked = checkSetupConfig(body.engine, body.config);
  if (!checked.ok) return failure(checked.error);
  try {
    const engine = body.engine;
    return await withSetupLock(user.id, async (setups) => {
      const rows = await setups.list();
      const usage = usageOf(rows);
      const full = checkSetupRoom({ count: usage.count, totalBytes: usage.bytes, newBytes: checked.sizeBytes, isNew: true });
      if (full) return failure(full);
      const row = await setups.insert({ engine, name, config: checked.config, sizeBytes: checked.sizeBytes });
      return NextResponse.json({ setup: toDto(row), usage: usageOf([...rows, row]) }, { status: 201 });
    });
  } catch {
    return unavailable();
  }
}

// "Delete all saved setups".
export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return unauthenticated();
  try {
    await deleteAllSetups(user.id);
    return NextResponse.json({ ok: true });
  } catch {
    return unavailable();
  }
}
