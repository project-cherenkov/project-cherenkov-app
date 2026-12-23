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

type Executor = Pick<typeof db, "select">;

export async function listSetups(userId: string, executor: Executor = db): Promise<SetupRow[]> {
  return executor.select(columns).from(vizSetups).where(eq(vizSetups.userId, userId)).orderBy(sql`${vizSetups.updatedAt} desc`);
}

export async function findShared(token: string) {
  const [row] = await db
    .select({ engine: vizSetups.engine, name: vizSetups.name, config: vizSetups.config })
    .from(vizSetups)
    .where(eq(vizSetups.shareToken, token))
    .limit(1);
  return row;
}

type NewSetup = { engine: string; name: string; config: Record<string, unknown>; sizeBytes: number };
type SetupChanges = Partial<{ name: string; config: Record<string, unknown>; sizeBytes: number; shareToken: string | null }>;

/** The reads and writes available while one account's setups are locked. */
export interface LockedSetups {
  list: () => Promise<SetupRow[]>;
  insert: (values: NewSetup) => Promise<SetupRow>;
  update: (id: string, values: SetupChanges) => Promise<SetupRow | undefined>;
}

/**
 * Runs `work` in a transaction that holds a per-account advisory lock, so that
 * "check the limits, then write" cannot interleave with the same account's other
 * requests. Other accounts are not blocked; the lock ends with the transaction.
 */
export async function withSetupLock<T>(userId: string, work: (setups: LockedSetups) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`viz_setups:${userId}`}))`);
    return work({
      list: () => listSetups(userId, tx),
      insert: async (values) => {
        const [row] = await tx.insert(vizSetups).values({ userId, ...values }).returning(columns);
        return row!;
      },
      update: async (id, values) => {
        const [row] = await tx
          .update(vizSetups)
          .set({ ...values, updatedAt: new Date() })
          .where(and(eq(vizSetups.id, id), eq(vizSetups.userId, userId)))
          .returning(columns);
        return row;
      },
    });
  });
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
