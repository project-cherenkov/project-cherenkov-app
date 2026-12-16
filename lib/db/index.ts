import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";
import { getLocalPgliteClient, isLocalDbAllowed } from "./local";

type Database = ReturnType<typeof drizzle<typeof schema>>;

let cached: Database | null = null;

// Constraint: must not throw at import time when DATABASE_URL is
// unset — Phase 1's own build has to keep succeeding with zero env vars.
// The Neon client / Drizzle instance is only actually
// constructed the first time a caller reads a property off `db` (i.e. the
// first real query), not when this module is loaded.
function getDb(): Database {
  if (cached) return cached;

  const url = process.env.DATABASE_URL;
  if (!url) {
    // Development only: no DATABASE_URL means "use the zero-setup local
    // database" (see lib/db/local.ts). Production still fails loudly below.
    if (isLocalDbAllowed()) {
      // Another driver, same Postgres dialect and schema. The cast keeps the
      // rest of the app typed against the Neon database it runs on in production.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { drizzle: drizzlePglite } = require("drizzle-orm/pglite") as typeof import("drizzle-orm/pglite");
      cached = drizzlePglite(getLocalPgliteClient(), { schema }) as unknown as Database;
      return cached;
    }
    throw new Error(
      "DATABASE_URL is not set. Phase 2 features (auth, quizzes, the study " +
        "planner) need it — see .env.example. Phase 1's archive doesn't use " +
        "the database at all, so if you're seeing this from an archive page " +
        "something imported lib/db that shouldn't have.",
    );
  }

  const pool = new Pool({ connectionString: url });
  cached = drizzle(pool, { schema });
  return cached;
}

// A Proxy so every call site can keep writing `db.select()...` /
// `db.insert()...` exactly as Drizzle's own docs show, while construction
// itself stays deferred to first real use (see getDb() above). Every
// property access funnels through getDb(), so the lazy-construction and
// missing-DATABASE_URL error both happen at the same single point.
export const db: Database = new Proxy({} as Database, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb(), prop, receiver);
  },
});

export type { Database };
