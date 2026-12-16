// Zero-setup local database for development (PGlite: real Postgres compiled to
// WASM, running inside the Node process, persisted to a folder on disk).
//
// Used ONLY when DATABASE_URL is unset and NODE_ENV is not "production" — see
// lib/db/index.ts and drizzle.config.ts. Production never falls back to this: a
// deployed instance with a missing DATABASE_URL must fail loudly, not quietly
// write to a throwaway folder on a serverless filesystem.
//
// Deliberately free of imports from the rest of the app so drizzle.config.ts
// and the CLI scripts can use it.
import { closeSync, existsSync, openSync, readFileSync, unlinkSync, writeSync } from "node:fs";
import { resolve } from "node:path";

// One level deep on purpose: PGlite creates this folder with a non-recursive
// mkdir, so its parent (the repo root) must already exist.
export const LOCAL_DB_DIR = ".local-db";

// The env files Next.js reads in development, highest priority first.
// scripts/load-env.ts loads them for CLI scripts; the check below looks in the
// same list, so the two can never disagree about which files count.
export const ENV_FILES = [".env.development.local", ".env.local", ".env.development", ".env"];
const LOCK_FILE = ".local-db.lock";

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM = the process exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

// PGlite takes no lock of its own. Two processes opening the same folder both
// "work", and then the last one to write silently overwrites the other (tested:
// two writers inserting 300 rows each ended with only one writer's rows). So a
// process claims the folder with a lock file holding its PID. A lock left behind
// by a crashed process is detected (PID no longer running) and taken over.
export function acquireLocalDbLock(): void {
  const lockPath = resolve(LOCK_FILE);

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(lockPath, "wx");
      writeSync(fd, String(process.pid));
      closeSync(fd);
      process.once("exit", () => {
        try {
          if (readFileSync(lockPath, "utf8").trim() === String(process.pid)) unlinkSync(lockPath);
        } catch {
          // Already gone; nothing to release.
        }
      });
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const owner = Number(readFileSync(lockPath, "utf8").trim());
      if (owner === process.pid) return;
      if (owner && isProcessAlive(owner)) {
        throw new Error(
          `The local database (${LOCAL_DB_DIR}/) is in use by another process (PID ${owner}), ` +
            "most likely `pnpm dev`. Only one process can use it at a time, because two " +
            "would silently overwrite each other's data. Stop that process and try again, or " +
            "set DATABASE_URL to use a Postgres server instead.",
        );
      }
      unlinkSync(lockPath); // stale lock from a crashed process
    }
  }
  throw new Error(`Could not acquire ${LOCK_FILE}. Delete it if no other process is running.`);
}

// Safety net for a process that did not load the env files (CLI scripts import
// scripts/load-env.ts first, so they normally have). A DATABASE_URL that exists
// only in an env file is invisible to such a process; falling back to the local
// database then would quietly point it at a different database than the dev
// server uses, so refuse instead.
function assertNoUnloadedDatabaseUrl(): void {
  for (const file of ENV_FILES) {
    if (!existsSync(file)) continue;
    if (/^\s*DATABASE_URL\s*=/m.test(readFileSync(file, "utf8"))) {
      throw new Error(
        `DATABASE_URL is set in ${file} but not in this process's environment, so it would fall ` +
          "back to the local database. Load the env files first (see scripts/load-env.ts), or " +
          "remove it from the file to use the local database.",
      );
    }
  }
}

export function isLocalDbAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

type LocalClient = import("@electric-sql/pglite").PGlite;

const globalForLocalDb = globalThis as unknown as { __cherenkovLocalPglite?: LocalClient };

// Reused through globalThis because Next's dev server re-evaluates modules on
// hot reload; a second PGlite on the same folder in the same process would
// corrupt data just like a second process does.
export function getLocalPgliteClient(): LocalClient {
  if (globalForLocalDb.__cherenkovLocalPglite) return globalForLocalDb.__cherenkovLocalPglite;
  assertNoUnloadedDatabaseUrl();
  acquireLocalDbLock();
  // `require` (not a top-level import) so production bundles never load PGlite.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
  console.info(`[db] DATABASE_URL is not set; using the local database in ${LOCAL_DB_DIR}/`);
  const client = new PGlite(LOCAL_DB_DIR);
  globalForLocalDb.__cherenkovLocalPglite = client;
  return client;
}
