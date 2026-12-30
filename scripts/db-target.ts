import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

export interface DatabaseTarget {
  kind: "local" | "postgres";
  name: string;
  username: string | null;
  host: string | null;
  connectionString: string | null;
  endpointId: string | null;
  region: string | null;
  pooled: boolean;
  source: string;
}

function redactConnectionString(parsed: URL): string {
  const redacted = new URL(parsed);
  if (redacted.password) redacted.password = "<redacted>";
  for (const key of redacted.searchParams.keys()) {
    if (/password|token|secret|api.?key|credential/i.test(key)) {
      redacted.searchParams.set(key, "<redacted>");
    }
  }
  return redacted.toString();
}

export function getDatabaseTarget(url = process.env.DATABASE_URL): DatabaseTarget {
  if (!url) {
    return {
      kind: "local",
      name: ".local-db",
      username: null,
      host: null,
      connectionString: null,
      endpointId: null,
      region: null,
      pooled: false,
      source: "DATABASE_URL is not set",
    };
  }

  try {
    const parsed = new URL(url);
    const name = decodeURIComponent(parsed.pathname.replace(/^\/+/, "")) || "(unnamed)";
    const host = parsed.hostname;
    const neonHostMatch = host.match(/^(ep-[a-z0-9-]+?)(-pooler)?\.(.+)$/i);
    const endpointLabel = neonHostMatch?.[1] ?? null;
    return {
      kind: "postgres",
      name,
      username: parsed.username ? decodeURIComponent(parsed.username) : null,
      host: parsed.host,
      connectionString: redactConnectionString(parsed),
      endpointId: endpointLabel,
      region: neonHostMatch?.[3] ?? null,
      pooled: Boolean(neonHostMatch?.[2]),
      source: process.env.DATABASE_URL_SOURCE || "environment",
    };
  } catch {
    return {
      kind: "postgres",
      name: "(unparseable URL)",
      username: null,
      host: null,
      connectionString: "(unparseable; not displayed)",
      endpointId: null,
      region: null,
      pooled: false,
      source: process.env.DATABASE_URL_SOURCE || "environment",
    };
  }
}

export async function confirmDatabaseTarget(operation: string): Promise<void> {
  if (process.env.CHERENKOV_DB_CONFIRMED === "1") return;
  if (process.argv.includes("--yes")) return;

  const target = getDatabaseTarget();

  console.log(`\n[db target] ${operation}`);
  console.log(`  Source: ${target.source}`);
  if (target.kind === "local") {
    console.log(`  Database: ${target.name} (local PGlite)`);
  } else {
    console.log(`  Database: ${target.name}`);
    console.log(`  User/role: ${target.username || "(not specified)"}`);
    console.log(`  Host: ${target.host || "(unknown)"}`);
    console.log(`  Connection string: ${target.connectionString}`);
    if (target.endpointId) {
      console.log(`  Neon endpoint ID: ${target.endpointId}`);
      console.log(`  Neon region: ${target.region}`);
      console.log(`  Endpoint type: ${target.pooled ? "pooled" : "direct"}`);
      console.log("  Neon project name/ID: not present in the connection string");
      console.log("  Neon branch name/ID: not present in the connection string");
    }
  }

  if (!stdin.isTTY) {
    throw new Error(
      "Refusing to change a database in a non-interactive shell. Re-run interactively and type yes, or use --yes only for intentional automation.",
    );
  }

  const readline = createInterface({ input: stdin, output: stdout });
  try {
    const answer = (await readline.question('Type "yes" to continue: ')).trim();
    if (answer !== "yes") {
      throw new Error("Database change cancelled.");
    }
  } finally {
    readline.close();
  }
}
