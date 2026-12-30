# Testing Keystatic and signed-in pages locally (no GitHub login)

> Status: current. For people and AI agents testing on their own copy of the app. No GitHub login, deployment access or real credentials are needed.

Keystatic has two storage modes. When `KEYSTATIC_GITHUB_CLIENT_ID` is unset it runs in **local mode**: `/keystatic` has no login and saves straight to the files in your working copy. That is the mode to test in.

## Before you start

- **Do not copy `.env.example` or use an existing env file with real values.** Work in a fresh clone.
- Check that your shell does not already set these. Both commands below should print nothing:

  ```bash
  printenv DATABASE_URL
  printenv KEYSTATIC_GITHUB_CLIENT_ID
  ```

  The database commands below use `--yes`, which skips the confirmation prompt. With a real `DATABASE_URL` set they would change that database.
- Node 22 (22.22.2 or later) and pnpm 9.15.0 (`npm i -g pnpm@9.15.0`).
- The app reads the last commit date at startup. If you have a ZIP download instead of a clone, run `git init && git add -A && git commit -m snapshot` first.

## Setup

Create `.env.local` with only these lines:

```bash
BETTER_AUTH_SECRET="local-test-secret-not-for-production-0123456789"
BETTER_AUTH_URL="http://localhost:3000"
ADMIN_EMAILS="agent@example.test"
```

Then:

```bash
pnpm install
pnpm db:migrate --yes
pnpm db:seed --yes      # also runs `pnpm generate`
pnpm dev
```

The database lines should say `DATABASE_URL is not set; using the local database in .local-db/`. If they name a remote host, stop.

## What needs an account

| Feature | Account needed |
| --- | --- |
| `/keystatic` collections and the Team singleton | None |
| Saving in the scene builder | Signed in as an `ADMIN_EMAILS` address |
| `/keystatic/quiz-bank` | Signed in as an `ADMIN_EMAILS` address |
| `/keystatic/team-photo` upload | Same, plus a Vercel Blob token (not available locally) |
| Planner and account pages | Any account |

Sign up at `http://localhost:3000/en/signup` with `agent@example.test` and any test password. The account stays in `.local-db/`, so sign in next time. Use a second address to check what a non-editor sees.

## Rules while testing

- Local saves change real files. Use a `test-` prefix for anything you create (quiz question IDs have their own format, so use an unused number and note it).
- Before finishing, run `git status`, delete your test files and restore any edited ones.
- Only one process can use `.local-db/`. Stop `pnpm dev` before running any `db:` command.
- Local mode has no authentication. Do not expose the dev server through a public URL or tunnel.
- Never test against the production site or database.

## Errors and what they mean

| What you see | Cause and fix |
| --- | --- |
| `/keystatic` or `/api/keystatic/*` returns 404 | GitHub mode is on (`KEYSTATIC_GITHUB_CLIENT_ID` has any value, even a placeholder), or you are running a production build. Unset it and use `pnpm dev`. |
| Signup returns 500 | `DATABASE_URL` points to a database that does not exist. Remove it. |
| `Failed to load next.config.mjs` with `not a git repository` | See the ZIP note above. |
| `The local database (.local-db/) is in use by another process` | Stop `pnpm dev`, run the command, start it again. |
| 401 when saving a scene | Not signed in. |
| 403 `Content editor authorization required.` | The address is not in `ADMIN_EMAILS`, or `RESEND_API_KEY` and `EMAIL_FROM` are both set, which makes editors verify their email. |
| 503 about `BLOB_READ_WRITE_TOKEN` on photo upload | Expected locally. |
| `Failed to fetch font` from Google Fonts | Network blocks it. Fallback fonts are used; do not judge typography. |
| Failed requests to `static.blockly.com` | Network blocks Blockly's media files. |
| `Field validation failed: vizConfig.value: Key on object value ... is not allowed` | Known limitation: the Keystatic form cannot open an editorial that stores a composed or programmable scene. |

## Not covered by local mode

GitHub sign-in, saving to `keystatic/` branches and the scene builder's GitHub authorization only exist in GitHub mode. They need a real GitHub app and a human to check them.
