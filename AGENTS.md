# Notes for AI agents

## Start here

Project Cherenkov is an Indonesian-first learning archive for olympiad informatics, physics and astronomy. The interface is bilingual (Indonesian and English); most editorial content is written in English. Read the root [README.md](README.md) for the architecture and setup, then consult the focused developer notes in [docs/README.md](docs/README.md) for the task at hand.

Before editing, inspect the relevant code, schema, tests and current Git status. Preserve unrelated staged, unstaged and untracked work. Make the smallest change that satisfies the task, follow established patterns, and update directly related tests and documentation.

## Sources of truth

- Runtime behavior and accepted data are determined by code, schemas and tests. Project documentation records product decisions; agent instructions describe workflows. If these conflict, investigate and report the conflict instead of silently choosing.
- `/docs` is the public, localized documentation in `content/docs/<locale>/`. The repository's `docs/` folder is internal developer documentation and is not published to the site. The root `README.md` describes the project and setup.
- Dated review/history documents and dated snapshots are not live inventories. Verify current behavior and content against the codebase before relying on them.

## Repository workflows

- Use the pinned toolchain: Node.js 22 and pnpm 9 (`pnpm@9.15.0` in `package.json`). After a fresh install, run `pnpm generate` when generated Velite content is needed.
- Prefer focused tests for the changed behavior. Available checks include `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build`; run the smallest relevant checks and report anything not run.
- UI strings belong in matching files under both `messages/en/` and `messages/id/`; keep keys and interpolation placeholders in parity. The default locale is Indonesian (`id`). See [internationalization](docs/engineering/internationalization.md).
- Published editorial, material, update and public-doc content has translation/integrity requirements. Follow the relevant writer or revision instructions indexed in [docs/agents/README.md](docs/agents/README.md), and verify content schemas rather than copying old examples blindly.
- Never hand-write migration SQL, journal entries or Drizzle snapshots. Change `lib/db/schema.ts`, run `pnpm db:generate`, review generated SQL, and follow [database migration guidance](docs/engineering/database-migrations.md).

## Data, credentials and signed-in testing

- Never expose, copy into responses, commit, or send secrets to external services. Do not assume `.env`, `.env.local` or process environment values are safe to use.
- Do not run database migrations, seeds or other write operations against a remote or production database unless the user explicitly authorizes that target. Confirm the database target before any intentional database write; avoid `--yes` unless automation is explicitly intended.
- Before testing Keystatic or any signed-in page, read [local Keystatic testing](docs/engineering/local-keystatic-testing.md). It documents local-only testing without GitHub login or real credentials. Do not copy `.env.example` for this workflow, use real credentials, or expose the local server through a public URL or tunnel.
- Keystatic local mode writes to the working tree. Use clearly marked test content and remove only the test data created for the task; inspect `git status` before finishing.