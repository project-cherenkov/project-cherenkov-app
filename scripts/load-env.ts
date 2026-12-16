// Loads the same env files Next.js reads in development, so CLI scripts see
// DATABASE_URL (and the rest) from .env / .env.local without exporting them by
// hand. Import it FIRST in any script that uses the database:
//
//   import "./load-env";
//
// Precedence matches Next: a variable already set in the shell always wins, then
// the earlier file in ENV_FILES wins over the later ones (process.loadEnvFile
// never overwrites a variable that is already set).
//
// Because a script now follows whatever DATABASE_URL is in your env files, it
// prints which database it will use. Check that line before seeding or migrating:
// if .env points at the real Neon database, so does the script.
import { existsSync } from "node:fs";
import { ENV_FILES } from "../lib/db/local";

const fromShell = Boolean(process.env.DATABASE_URL);
const loaded: string[] = [];
for (const file of ENV_FILES) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
    loaded.push(file);
  }
}

const url = process.env.DATABASE_URL;
if (url) {
  let host = "(unparseable URL)";
  try {
    host = new URL(url).host;
  } catch {
    // Keep the placeholder; the driver will report the real problem.
  }
  console.info(
    `[db] DATABASE_URL (${fromShell ? "from the shell" : `from ${loaded.join(", ")}`}) -> ${host}`,
  );
}
