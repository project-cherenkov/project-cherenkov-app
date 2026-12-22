import { and, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { vizSetups } from "@/lib/db/schema";

// Database access for saved setups. Every function takes the authenticated
// user's id and filters by it; only `findShared` reads by token alone.

export interface SetupRow {
  id: string;
  engine: string;
  name: string;
  config: Record<string, unknown>;
  sizeBytes: number;
  shareToken: string | null;
  updatedAt: Date;
}

const columns = {
  id: vizSetups.id,
  engine: vizSetups.engine,
  name: vizSetups.name,
  config: vizSetups.config,
  sizeBytes: vizSetups.sizeBytes,
  shareToken: vizSetups.shareToken,
  updatedAt: vizSetups.updatedAt,
};

export async function listSetups(userId: string): Promise<SetupRow[]> {
  return db.select(columns).from(vizSetups).where(eq(vizSetups.userId, userId)).orderBy(sql`${vizSetups.updatedAt} desc`);
}

export async function findSetup(userId: string, id: string): Promise<SetupRow | undefined> {
  const [row] = await db
    .select(columns)
    .from(vizSetups)
    .where(and(eq(vizSetups.id, id), eq(vizSetups.userId, userId)))
    .limit(1);
  return row;
}

export async function findShared(token: string) {
  const [row] = await db
    .select({ engine: vizSetups.engine, name: vizSetups.name, config: vizSetups.config })
    .from(vizSetups)
    .where(eq(vizSetups.shareToken, token))
    .limit(1);
  return row;
}

export async function insertSetup(
  userId: string,
  values: { engine: string; name: string; config: Record<string, unknown>; sizeBytes: number },
): Promise<SetupRow> {
  const [row] = await db.insert(vizSetups).values({ userId, ...values }).returning(columns);
  return row!;
}

export async function updateSetup(
  userId: string,
  id: string,
  values: Partial<{ name: string; config: Record<string, unknown>; sizeBytes: number; shareToken: string | null }>,
): Promise<SetupRow | undefined> {
  const [row] = await db
    .update(vizSetups)
    .set({ ...values, updatedAt: new Date() })
    .where(and(eq(vizSetups.id, id), eq(vizSetups.userId, userId)))
    .returning(columns);
  return row;
}

export async function deleteSetup(userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(vizSetups)
    .where(and(eq(vizSetups.id, id), eq(vizSetups.userId, userId)))
    .returning({ id: vizSetups.id });
  return rows.length > 0;
}

export async function deleteAllSetups(userId: string): Promise<void> {
  await db.delete(vizSetups).where(eq(vizSetups.userId, userId));
}
