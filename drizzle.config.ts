import { defineConfig } from "drizzle-kit";
import { LOCAL_DB_DIR } from "./lib/db/local";

// Drizzle Kit's own config for `pnpm db:generate` / `pnpm db:migrate`.
// This file is a CLI-time concern (drizzle-kit reads it directly when you
// run those commands) — it is never imported by the app itself, so unlike
// lib/db/index.ts it doesn't need to defer reading DATABASE_URL.
//
// With DATABASE_URL set, commands target that Postgres server (Neon). With it
// unset, they target the zero-setup local database in .local-db/ (PGlite; see
// lib/db/local.ts). `pnpm db:migrate` goes through scripts/db-migrate.ts, which
// guards that folder against being used by two processes at once.
const schema = "./lib/db/schema.ts";
const out = "./drizzle";

export default process.env.DATABASE_URL
  ? defineConfig({
      schema,
      out,
      dialect: "postgresql",
      dbCredentials: { url: process.env.DATABASE_URL },
    })
  : defineConfig({
      schema,
      out,
      dialect: "postgresql",
      driver: "pglite",
      dbCredentials: { url: `./${LOCAL_DB_DIR}` },
    });
