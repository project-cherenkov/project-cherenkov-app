import "./load-env";
import { spawnSync } from "node:child_process";
import { confirmDatabaseTarget } from "./db-target";

async function main() {
  await confirmDatabaseTarget("seed topics and sync quiz questions");

  const env = { ...process.env, CHERENKOV_DB_CONFIRMED: "1" };
  const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  for (const script of ["scripts/seed-topics.ts", "scripts/seed-quiz-questions.ts"]) {
    const result = spawnSync(pnpm, ["exec", "tsx", script], {
      stdio: "inherit",
      env,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}

main().catch((error) => {
  console.error(`db:seed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
