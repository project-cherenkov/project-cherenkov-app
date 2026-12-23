import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth-guard";
import {
  checkSetupConfig,
  checkSetupRoom,
  cleanSetupName,
  isSetupId,
  newShareToken,
} from "@/lib/viz-setups";
import { deleteSetup, withSetupLock } from "@/lib/viz-setups-store";
import { failure, readJsonObject, toDto, unauthenticated, unavailable, usageOf } from "@/lib/viz-setups-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

// Rename, replace the configuration, or start or stop sharing. Someone else's
// setup and one that does not exist both answer 404.
export async function PATCH(request: Request, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthenticated();
  const { id } = await params;
  if (!isSetupId(id)) return failure("not_found");
  const body = await readJsonObject(request);
  if (!body) return failure("bad_config");

  try {
    return await withSetupLock(user.id, async (setups) => {
      const current = (await setups.list()).find((row) => row.id === id);
      if (!current) return failure("not_found");
      const changes: Parameters<typeof setups.update>[1] = {};

      if ("name" in body) {
        const name = cleanSetupName(body.name);
        if (!name) return failure("bad_name");
        changes.name = name;
      }
      if ("config" in body) {
        const checked = checkSetupConfig(current.engine, body.config);
        if (!checked.ok) return failure(checked.error);
        const rows = await setups.list();
        const room = checkSetupRoom({
          count: rows.length,
          totalBytes: usageOf(rows).bytes,
          newBytes: checked.sizeBytes,
          replacedBytes: current.sizeBytes,
          isNew: false,
        });
        if (room) return failure(room);
        changes.config = checked.config;
        changes.sizeBytes = checked.sizeBytes;
      }
      if ("shared" in body) {
        if (typeof body.shared !== "boolean") return failure("bad_config");
        // Keep an existing link when it is asked for again; make a new one only when there is none.
        changes.shareToken = body.shared ? (current.shareToken ?? newShareToken()) : null;
      }
      if (Object.keys(changes).length === 0) return failure("bad_config");

      const row = await setups.update(id, changes);
      if (!row) return failure("not_found");
      const rows = await setups.list();
      return NextResponse.json({ setup: toDto(row), usage: usageOf(rows) });
    });
  } catch {
    return unavailable();
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthenticated();
  const { id } = await params;
  if (!isSetupId(id)) return failure("not_found");
  try {
    return (await deleteSetup(user.id, id)) ? NextResponse.json({ ok: true }) : failure("not_found");
  } catch {
    return unavailable();
  }
}
