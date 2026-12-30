// `pnpm db:migrate` — applies drizzle/ to the database.
//
//   DATABASE_URL set    -> migrates that Postgres server (Neon), as before.
//   DATABASE_URL unset  -> migrates the local development database in
//                          .local-db/ (created on first run). Refuses to run
//                          while another process (usually `pnpm dev`) is using it.
//
// Any extra arguments are passed through to `drizzle-kit migrate`.
import "./load-env";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { acquireLocalDbLock, LOCAL_DB_DIR } from "../lib/db/local";
import { confirmDatabaseTarget } from "./db-target";

async function main() {
  await confirmDatabaseTarget("apply database migrations");

  if (!process.env.DATABASE_URL) {
    try {
      acquireLocalDbLock();
    } catch (error) {
      console.error(`db:migrate: ${(error as Error).message}`);
      process.exit(1);
    }
    console.log(`DATABASE_URL is not set; migrating the local database in ${LOCAL_DB_DIR}/`);
  }
  // The lock above is held by this process until it exits, so drizzle-kit (a
  // child process) can open the folder safely.
  const require = createRequire(import.meta.url);
  const drizzleKitCli = resolve(dirname(require.resolve("drizzle-kit")), "bin.cjs");
  const drizzleArgs = process.argv.slice(2).filter((arg) => arg !== "--yes");
  const result = spawnSync(
    process.execPath,
    [drizzleKitCli, "migrate", ...drizzleArgs],
    { stdio: "inherit" },
  );
  if (result.error) {
    console.error(`db:migrate: failed to start Drizzle Kit: ${result.error.message}`);
    process.exit(1);
  }
  process.exit(result.status ?? 1);
}

main().catch((error) => {
  console.error(`db:migrate: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
