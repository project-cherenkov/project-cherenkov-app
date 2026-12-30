# Project Cherenkov

> Last reviewed: 2026-11-22

## Table of contents

1. [Short description](#i-short-description)
2. [Tech stack and hosting](#ii-tech-stack-and-hosting)
3. [Project structure](#iii-project-structure)
4. [Getting started](#iv-getting-started)
5. [Content model: writing an editorial](#v-content-model-writing-an-editorial)
6. [Syllabus and materials](#vi-syllabus-and-materials) · [Documentation pages (`/docs`)](#vi-b-documentation-pages-docs)
7. [Editing content in the browser (Keystatic)](#vii-editing-content-in-the-browser-keystatic)
8. [Composed and programmable scenes (the scene builder)](#viii-composed-and-programmable-scenes-the-scene-builder)
9. [Accounts and study planner](#ix-accounts-and-study-planner)
10. [Internationalisation](#x-internationalisation)
11. [Deploying](#xi-deploying)
12. [FAQ](#xii-faq)
13. [Current status and open questions](#xiii-current-status-and-open-questions)

---

## I. Short description

Project Cherenkov is a growing, open-source learning archive for olympiad informatics, physics and astronomy. Its syllabus maps the territory, materials establish the concepts behind syllabus topics, and editorials investigate particular ideas through interactive visualisations and rigorous reasoning. Today the project is Indonesia-first: the study planner and its Neutrino companion follow the OSN stages. The syllabus pages combine the Indonesian OSN syllabus with the international ones (IPhO for physics, IOI for informatics, IOAA for astronomy) and label each topic with the syllabuses that list it. It is not limited to Indonesian olympiads, but no international planner is built yet. Main writing is in English; the interface is bilingual (English and Indonesian). See [`docs/project/overview.md`](docs/project/overview.md) for the broader definition.

The public site has three sections, joined by the OSN syllabus:

| Section | What it is | Where it lives |
| --- | --- | --- |
| Syllabus | The official OSN scope for each subject, topic by topic, showing which topics already have a material and/or editorials. | `lib/syllabus/data/*.ts` (structured data, not MDX). A topic may carry optional Cherenkov-authored `subtopics` (the 5th argument of `topic(...)`, built with `subtopic(...)`); they are not in the source syllabus, share one id namespace with topics, can hold a material and editorials of their own, and are invisible to the planner, which stays at topic level. |
| Materials | Concise, unsigned explanations of a syllabus topic or subtopic: definitions, key results, derivations, procedures and common traps. Visualisations are optional. | `content/materials/<subject>/*.mdx` |
| Editorials | Focused investigations of a question, case, phenomenon or problem, developed through an interactive visualisation and a complete argument. | `content/editorials/<subject>/*.mdx` |

Materials and editorials are complementary, not a required sequence: a material establishes the overall concept of a syllabus topic, while an editorial explores a particular idea at work in a concrete situation. An editorial should add an investigation or insight rather than simply repeat a material. The editorial archive is indexed by principle (the general idea it teaches) and, where relevant, error type (a specific misconception it addresses). Error type is not required for every editorial. Browse by topic through the syllabus and materials sections.

This repo contains Phase 1 (the public library, syllabus, materials, and documentation), Phase 2 (user accounts and core topic progress), and the implemented Phase 3 adaptive study planner (OSN path). Visitors can browse, read, and interact with public content and take reviewed topic quizzes without an account; signed-in users can save quiz attempts, configure their OSN stage, weekly hours, and topic self-ratings to generate an adaptively scheduled study plan, track daily sessions and reviews, and verify mastery. See `docs/product/phase-3-planner.md` for the Phase 3 planner architecture.

Content is git-committed MDX, not stored in a database: there is no CRUD backend for editorials or materials, only files under `content/`, compiled at build time. Editing happens either by editing those files directly, or through an in-site CMS layer ([Section VII](#vii-editing-content-in-the-browser-keystatic)) that writes back to the same files.

## Legal and contact

- Licence: [LICENSE](LICENSE) (MIT)
- Terms: [TERMS.md](TERMS.md)
- Privacy: [PRIVACY.md](PRIVACY.md)
- Project contact: projectcherenkov@gmail.com

These documents live in their own files and not inside the README. The site footer links to all three, plus the contact address.

---

## II. Tech stack and hosting

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | [Next.js](https://nextjs.org/) 15 (App Router) + React 19 + TypeScript | Server-rendered pages for content that should be crawlable and fast on a first load, with the App Router's per-route code splitting keeping each editorial's (potentially heavy) visualisation out of every other page's bundle. `middleware.ts` opts in to the Node.js middleware runtime (stable since Next 15.5) because it checks Better Auth sessions. See [Section IX](#ix-accounts-and-study-planner). |
| Styling | [Tailwind CSS](https://tailwindcss.com/) 3 + hand-rolled shadcn/ui-style primitives (`components/ui/`, built on Radix) + [next-themes](https://github.com/pacocoursey/next-themes) | Utility-first styling with design tokens (`tailwind.config.ts`) as the single source of truth for colour and spacing, so hex values are not scattered through components. Light/dark theme follows the system by default, with a manual toggle. |
| Content pipeline | MDX compiled with [Velite](https://velite.js.org) | Six collections (`editorials`, `materials`, their translations, `updates` and `docs`), each with a typed, Zod-validated frontmatter schema (`velite.config.ts`) checked at build time. Visualisation-specific `vizConfig` shapes are additionally checked by runtime type guards because their frontmatter field is intentionally generic. `lib/content.ts`, `lib/updates.ts` and `lib/docs.ts` query Velite's generated `#content` collections; page routes never import `#content` directly. |
| Math typesetting | [KaTeX](https://katex.org/) via `remark-math`/`rehype-katex` | Compiled to static HTML at build time, so a reader's browser never runs math-rendering JS or reflows the page after load. |
| Visualisations | [D3](https://d3js.org/) (scales only) + Canvas 2D / `requestAnimationFrame` | Seven engines (`components/viz/`), dispatched by `vizConfig.discriminant` in an editorial's frontmatter (see [Section V](#v-content-model-writing-an-editorial)): five purpose-built (a graph/array stepper, a trajectory sandbox, an orbital sandbox, a blackbody spectrum comparison, a relative period sandbox) plus two authored visually: `composed-scene` (template-driven) and `programmable-scene` (a sandboxed, block-authored program). See [Section VIII](#viii-composed-and-programmable-scenes-the-scene-builder). D3 is used narrowly for its scale maths, not as a full charting layer, since each engine's rendering is bespoke. |
| Block editor | [Blockly](https://developers.google.com/blockly) | Authoring-only dependency of the scene builder's `programmable-scene` mode. It is kept out of every reader-facing page's JavaScript; `pnpm build` ends with a script that fails the build if it leaks (see [Section IV](#iv-getting-started)). |
| i18n | [next-intl](https://next-intl.dev/) | Locale-prefixed routing (`id`/`en`) via `middleware.ts` and `i18n/routing.ts`. See [Section X](#x-internationalisation). |
| CMS | [Keystatic](https://keystatic.com/) | In-site editing at `/keystatic`, mirroring `velite.config.ts`'s schema field-for-field (`keystatic.config.ts`): three editorial collections, three materials collections, and a `team` singleton. Local-storage mode in development, GitHub-storage mode (real OAuth-backed auth) in production. See [Section VII](#vii-editing-content-in-the-browser-keystatic). |
| Image uploads | [Vercel Blob](https://vercel.com/storage/blob) | Backs the team-photo upload path (`app/api/team-photo/route.ts`, used from `/keystatic/team-photo`). Gated by the same production rule as Keystatic itself, plus a per-request session and `ADMIN_EMAILS` check. See [Section VII](#vii-editing-content-in-the-browser-keystatic). |
| Database | [Neon](https://neon.tech/) serverless Postgres | Stores accounts, sessions, topics, quiz questions, quiz attempts, per-question responses (`quiz_question_responses`), study plans, plan items, user planner settings (`user_planner_settings`), and topic self-ratings (`topic_self_ratings`). |
| ORM and migrations | [Drizzle ORM](https://orm.drizzle.team/) | Defines the schema in TypeScript (`lib/db/schema.ts`); migrations are committed under `drizzle/`. |
| Authentication | [Better Auth](https://www.better-auth.com/) | Email/password authentication; Google and GitHub OAuth are optional and each activates when its client ID and secret are configured. Role resolution (`Inchoatus` vs `Primus Inter Pares`) checks `ADMIN_EMAILS` on `/account`. |
| Testing | [Vitest](https://vitest.dev/) | Unit and render-path tests live beside the code they cover (`*.test.ts(x)`), plus `content-integrity.test.ts`, `velite.config.test.ts`, `keystatic.config.test.ts`, `messages-parity.test.ts`, and `__tests__/middleware.test.ts` at the root. |
| Package manager | [pnpm](https://pnpm.io) 9 (pinned via `packageManager` in `package.json`) | n/a |

Hosting: [Vercel](https://vercel.com). The live deployment is available at [www.projectcherenkov.dev/en](https://www.projectcherenkov.dev/en). The repo is public at [github.com/project-cherenkov/project-cherenkov-app](https://github.com/project-cherenkov/project-cherenkov-app). Framework detection is automatic for Next.js, so no `vercel.json` is needed. See [Section XI](#xi-deploying) for deployment details.

`next.config.mjs` also applies baseline security headers to every route (`X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`) and sends a `Content-Security-Policy-Report-Only` header. The policy is deliberately non-enforcing while the Keystatic admin UI, Vercel Blob image host, KaTeX and Blockly surfaces are exercised; see `docs/engineering/security-headers.md`.

Phase 3 adaptive scheduling is implemented (`docs/product/phase-3-planner.md`). The earlier design sketch is preserved in `docs/history/phase-3-architecture.md`.

---

## III. Project structure

```text
app/[locale]/                    routes (everything is locale-prefixed)
  page.tsx                       home: hero, calls to action, recent editorials
  syllabus/                      syllabus index; syllabus/[subject]/ for one subject
  materials/                     materials index; materials/[subject]/[slug]/ for one material
  archive/                       editorial listing, filterable by subject/principle/errorType
  archive/[subject]/[slug]/      one editorial's page (+ opengraph-image.tsx)
  about/                         philosophy, team (from content/team), repo link
  docs/                          documentation: docs/ (index), docs/[slug] (one page); Section VI-b
  updates/                       dated project updates; the feed is at /updates/feed.xml
  account/                       account profile, role (Inchoatus / Primus Inter Pares), sign out
  privacy/ terms/                localized legal pages
  email-verified/ account-deleted/ post-authentication status pages
  [...rest]/                     catch-all that renders the localized 404 (real routes win)
  layout.tsx                     the ROOT layout: <html lang={locale}>, theme, header/footer, skip link
  opengraph-image.tsx            the site-wide social card (one per locale, built statically)
  login/ signup/                 Better Auth email/password (and optional Google) forms
  forgot-password/ reset-password/  password recovery flow
  planner/                       authenticated adaptive plan dashboard and onboarding
  planner/progress/ review/      authenticated progress and missed-question views
  planner/[subject]/[chapter]/   topic status, linked editorial, and quiz (the
                                  "chapter" segment contains the topic ID)
  timer/                         public study timer; saving sessions requires an account
  error.tsx, not-found.tsx       locale-scoped error and 404 pages (the corrupted screen,
                                  components/site/error-state.tsx; its extra flavour
                                  line is edited in lib/error-flavour.ts)
app/keystatic/                   Keystatic admin UI (gated in production, Section VII)
  layout.tsx                     its OWN root layout (<html lang="en">) + the floating
                                  "+ New visualization" button. There is no

                                  shared app/layout.tsx: the localized site and the admin UI
                                  are two root layouts so <html lang> can follow the URL.
  scene-builder/                 the scene builder page (Section VIII)
  scene-builder/new/             "New visualization" form: creates a stub editorial first
  team-photo/                    team-photo upload page
app/api/auth/[...all]/           Better Auth's catch-all handler
app/api/account/edit-access/     account access-edit endpoint
app/api/keystatic/               Keystatic's own API route (gated in production)
app/api/team-photo/              Vercel Blob upload endpoint (gated in production)
app/api/scene-builder/           POST: save a scene into an existing editorial
  new/                           POST: create the stub editorial for a new visualisation
  github-oauth/{start,callback}/ the scene builder's own GitHub OAuth flow
                                  (all gated in production, Section VIII)
app/api/search-index/[locale]/   build-time search index for the localized archive
app/api/calendar/                authenticated planner calendar feed and download routes
app/api/companion/               Neutrino settings, chat and saved-chat routes
app/api/home/viz-picks/          authenticated home-visualisation preferences
app/robots.ts, app/sitemap.ts    generated from the same content queries every page uses; the
                                  sitemap carries hreflang alternates for every URL
app/llms.txt/route.ts            /llms.txt: Markdown map of the site for LLM tools
app/icon.svg                     favicon
components/
  account/                       sign-out button
  auth/                          login and signup forms
  docs/                          MDX rendering for documentation (doc-mdx.tsx), docs navigation
  planner/                       plan dashboard, onboarding (settings & self-rating forms),
                                  chapter/topic view, and fallback even-spread overview
  quiz/                          quiz dialog
  seo/                           JSON-LD structured data injector
  ui/                            hand-rolled shadcn/ui-style primitives
  site/                          header, footer, cards, filters, archive sub-nav, theme toggle,
                                  syllabus controls, team-photo uploader, skip link
  site/scene-builder/            the scene builder UI: palette, inspector, timeline,
                                  Blockly block editor, new-visualisation form
  viz/                           the five purpose-built visualisation engines, the engine dispatcher
                                  (viz-engine.tsx) and shared playback controls
  viz/composed-scene/            composed-scene engine: element templates + renderer
  viz/programmable-scene/        programmable-scene engine: types, interpreter, component
  editorial-mdx.tsx, material-mdx.tsx   MDX rendering for editorials and materials
content/editorials/<subject>/    the editorial archive (MDX)
content/materials/<subject>/     materials (MDX), one per syllabus topic at most
content/team/                    Keystatic-managed team singleton (About page)
content/quiz/<subject>/          quiz questions, one YAML file per question (Keystatic collections `Quiz: <subject>`)
content/docs/<locale>/           documentation pages (MDX), English is the source of truth
lib/content.ts                   all querying/filtering of editorials and materials goes
                                  through here; pages never import Velite's #content directly
lib/syllabus/                    syllabus data (data/{informatics,physics,astronomy}.ts),
                                  types, authoring helpers, lookup functions
lib/library.ts                   joins syllabus + materials + editorials for the syllabus pages
lib/subjects.ts                  the three subjects, shared by runtime code
lib/team.ts                      reads the Keystatic team singleton for the About page
lib/admin-guard.ts               single source of truth for whether /keystatic, the
                                  team-photo route, and the scene-builder routes are
                                  reachable, plus the ADMIN_EMAILS check (Section VII)
lib/site.ts                      shared absolute site URL for sitemap/robots/Open Graph
lib/seo.ts, lib/seo-metadata.ts  canonical/hreflang/Open Graph metadata builders, the indexing
                                  switch, JSON-LD builders (pure, unit-tested)
lib/docs.ts, lib/docs-core.ts,   docs queries + English-fallback logic (core is pure),
  lib/docs-headings.ts            heading ids and table of contents
lib/fonts.ts                     the two next/font families, shared by both root layouts
lib/auth.ts, lib/auth-guard.ts,  Better Auth configuration, session checks, client,
  lib/auth-client.ts,             error-message mapping, safe post-login redirects
  lib/auth-error-messages.ts,
  lib/safe-redirect.ts
lib/account.ts,                  user account profile lookup and role resolution
  lib/account-roles.ts            (Inchoatus vs Primus Inter Pares based on ADMIN_EMAILS)
lib/plan-scheduler.ts,           Phase 3 adaptive scheduler pipeline: state loading,
  lib/plan-service.ts,            scheduling, database persistence, view model, and
  lib/plan-state.ts,              calendar date helpers
  lib/plan-view.ts,
  lib/plan-dates.ts,
  lib/plan-db.ts
lib/mastery.ts,                  Bayesian Beta posterior mastery estimation with decay
  lib/osn-stages.ts               and official/projected OSN stage dates
lib/planner-settings.ts,         planner settings validation, vocabulary constants,
  lib/planner-settings-actions.ts, client-server sync, and user server actions
  lib/planner-vocab.ts,
  lib/planner-sync.ts,
  lib/planner-actions.ts
lib/plan-generator.ts,           Phase 2 even-spread generator (deterministic fallback)
  lib/planner.ts                  and topic progress helpers
lib/quiz-bank/                   quiz-file loading, validation, and the git-to-database sync rules
content/quiz/<subject>/          quiz questions (YAML, one file per question), edited in Keystatic
lib/quiz*.ts                     quiz authoring validation, attempts, scoring, and response recording
lib/scene-builder-*.ts           frontmatter write-back (write), stub-editorial creation
                                  (create), GitHub API client (github), and the dedicated
                                  GitHub OAuth flow (oauth, oauth-client); Section VIII
lib/db/                          Drizzle schema and lazy Neon database client
lib/seed/                        pure logic behind the topic seed script
messages/{id,en}/                UI strings, one JSON file per feature area
i18n/                            next-intl routing and request configuration
drizzle/                         committed SQL migrations and Drizzle migration metadata
scripts/                         seed-topics.ts, seed-quiz-questions.ts,
                                  simulate-planner.ts, check-blockly-bundle-isolation.ts
middleware.ts                    locale routing, admin-surface gate, planner auth gate
docs/                            developer notes; index in docs/README.md
```

Developer-facing notes live in `docs/`. Start with [`docs/README.md`](docs/README.md), which indexes every file and says which one decides each topic. Maintained AI-agent workflows for creating and revising content live in [`docs/agents/`](docs/agents/README.md); they are subordinate to the application schemas, tests and current project decisions.

### Worktree and generated files

The Git worktree contains the application source, tracked MDX and JSON content, database migrations, tests and developer documentation. Several directories are intentionally local or generated and are not part of a clone's committed source:

- `node_modules/` contains pnpm-installed dependencies.
- `.velite/` contains generated, typed content data used by the app and typechecker.
- `.next/`, `out/` and `build/` contain Next.js or production build output.
- `.env` and `.env*.local` contain local secrets and deployment configuration.
- `drizzle/meta/` contains tracked Drizzle migration metadata alongside the tracked SQL migrations.

Run `pnpm generate` to recreate `.velite/` after a fresh checkout. Do not commit generated output, local environment files or dependency directories.

---

## IV. Getting started

CI runs on Node 22; use the same locally. (The test suite's `jsdom` 30 dependency declares Node `^22.22.2 || ^24.15.0 || >=26`.) Requires [pnpm](https://pnpm.io) 9.

```bash
git clone https://github.com/project-cherenkov/project-cherenkov-app.git
cd project-cherenkov-app
pnpm install
pnpm dev
```

### Stopping the app properly

`pnpm dev` starts both the Next.js server and the Velite content watcher. If you close the terminal with Ctrl+C repeatedly, a stale Node process can sometimes remain listening on a port, which is why you may later see warnings like `Port 3000 is in use, using available port 3001 instead`.

If that happens, stop the old process before relaunching the app:

```powershell
Get-NetTCPConnection -LocalPort 3000,3001,3002 -ErrorAction SilentlyContinue | Format-Table -AutoSize
```

Then terminate the owning process ID:

```powershell
Stop-Process -Id <PID> -Force
```

After that, start the app again:

```bash
pnpm dev
```

If you want to force a specific port while keeping both Next.js and Velite running, set `PORT` before starting the combined script:

```powershell
$env:PORT=3000; pnpm dev
```

Use any other port value you prefer. If the port is still busy, the app will continue to choose the next free one unless you first stop the process holding that port.

| Script | Does |
| --- | --- |
| `pnpm dev` | Runs `next dev` and `velite dev` together (via `concurrently`). Velite watches `content/` and regenerates its output automatically, so there is nothing to run separately. |
| `pnpm build` | `velite build && next build && tsx scripts/check-blockly-bundle-isolation.ts`. This is a full production build, followed by a check that Blockly's code has not leaked into any reader-facing page's JavaScript. The build fails if it has. |
| `pnpm generate` | `velite build` on its own. Run this once after a fresh clone if your editor complains that `#content` can't be found, or if a typecheck fails before you've ever run `pnpm dev`. |
| `pnpm lint` | `next lint`. |
| `pnpm typecheck` | `tsc --noEmit`. Also depends on `.velite/` existing, so run `pnpm generate` first if this is the very first command you run after cloning. |
| `pnpm test` | Runs the Vitest suite once. |
| `pnpm test:watch` | Runs Vitest in watch mode. |
| `pnpm db:generate` | Generates Drizzle migrations from `lib/db/schema.ts`; does not require a database connection. |
| `pnpm db:migrate` | Applies Drizzle migrations; requires `DATABASE_URL`. |
| `pnpm db:seed` | Generates Velite output, then seeds one topic per syllabus topic (`scripts/seed-topics.ts`) and the quiz bank (`scripts/seed-quiz-questions.ts`, add `--prune-legacy` to delete pre-bank questions that have no key); safe to re-run; requires `DATABASE_URL`. Shows the database target and asks for `yes` before writes; use `--yes` only for intentional automation. |
| `pnpm start` | Serves an already-built app (`next start`). |

If the planner says that topics are missing from the database, run the full seed after applying migrations:

```powershell
$env:DATABASE_URL = "<your Neon connection string>"
pnpm db:migrate
pnpm db:seed
```

`pnpm db:seed` is idempotent: it restores missing syllabus topic rows and syncs `content/quiz` into `quiz_questions` (`pnpm db:seed:quiz` runs only the quiz sync). Git is the source of truth for quiz content: a keyed question that differs from its file is overwritten from the file; nothing is ever deleted (a question whose file is gone is archived, so students' history is kept); and a question archived in the database stays archived until restored on `/keystatic/quiz-bank`. Rows made in the old database-only editor (`admin.*` keys) are left alone until `pnpm quiz:export-db --apply` moves them into git. Do not add `--prune-legacy` unless you intentionally want to delete older quiz rows that have no key. The sync is not part of `pnpm build` or any deploy hook: after a quiz change merges, run `pnpm db:seed:quiz` against the production database. The seed scripts read `DATABASE_URL` from the process environment; setting it in a `.env` file alone does not make it available to direct `tsx` scripts.

### Environment variables

The public site needs none of the variables below. Accounts, planner pages, quizzes and auth API routes require a configured database and Better Auth secret. The database and auth clients are lazy, so the archive can still build and run with zero configuration. `.env.example` has the current defaults; [`docs/engineering/cherenkov-env-vars-guide.md`](docs/engineering/cherenkov-env-vars-guide.md) has the full walkthrough for each variable. The short, deployment-oriented summary:

| Variable | Required? | Purpose | How to get it (summary) |
| --- | --- | --- | --- |
| `KEYSTATIC_GITHUB_CLIENT_ID` / `KEYSTATIC_GITHUB_CLIENT_SECRET` | Optional | Switches Keystatic from local-storage mode to GitHub-storage mode. Without them, `/keystatic` edits your local working copy directly, so there is nothing to configure. Also controls whether `/keystatic` is reachable at all once deployed. See [Section VII](#vii-editing-content-in-the-browser-keystatic). The scene builder ([Section VIII](#viii-composed-and-programmable-scenes-the-scene-builder)) reuses the same two variables to drive its own, separate GitHub OAuth flow. | Create a GitHub OAuth App under GitHub → Settings → Developer settings → OAuth Apps; set the homepage to your deployed URL and the callback to `https://<your-domain>/api/keystatic/github/oauth/callback`. |
| `KEYSTATIC_SECRET` | Required in production whenever `KEYSTATIC_GITHUB_CLIENT_ID` is set | Signs Keystatic's GitHub-mode session and the scene builder's short-lived GitHub-token cookie. If the client ID is set but this is not, the whole admin surface stays disabled in production (`lib/admin-guard.ts` fails closed rather than signing cookies with a guessable secret). | Run `openssl rand -base64 32` and paste the result. |
| `NEXT_PUBLIC_KEYSTATIC_GITHUB_ENABLED` | Do not set | A client-visible boolean that `next.config.mjs` derives automatically from `KEYSTATIC_GITHUB_CLIENT_ID` at build time, so the browser and server agree on Keystatic's storage mode. Setting it by hand just creates a way for the two to disagree. | Nothing to do. |
| `KEYSTATIC_GITHUB_REPO` | Optional | Which repo Keystatic and the scene builder commit to in GitHub-storage mode. Defaults to `project-cherenkov/project-cherenkov-app` if unset. Only needed if you're running a fork under a different name. | Usually leave unset. |
| `ADMIN_EMAILS` | Required for CMS editing / scene builder, and assigns the admin role | Comma-separated email allow-list for content editors. Required for team-photo uploads, saving/creating scenes in the scene builder (in local mode too), and grants the Primus Inter Pares role on `/account`. Non-admin users receive the Inchoatus role. | Add a list such as `editor@example.com, second-editor@example.com` to `.env.local` or Vercel's environment variables. |
| `BLOB_READ_WRITE_TOKEN` | Required for team-photo uploads | Powers the upload after authorisation succeeds. Without it, the route returns a clear error instead of failing inside Vercel Blob's own API. | Create a Vercel Blob store in the project, link it, and let Vercel create the variable automatically. |
| `NEXT_PUBLIC_SITE_URL` | Optional | Absolute origin used by `app/sitemap.ts`, `app/robots.ts`, and Open Graph metadata. Falls back to `http://localhost:3000` if unset. Set it to `https://www.projectcherenkov.dev` in Vercel. | Use the deployed origin. |
| `NEXT_PUBLIC_ALLOW_INDEXING` | Optional | The switch that lets search engines index the site. Unset (the default) = every page is `noindex, nofollow`. Set to `1` to make public pages indexable; account, login and planner pages stay `noindex` regardless, as do draft, fixture and placeholder-author content. Also controls whether `/llms.txt` lists the site. See [FAQ E](#e-is-the-site-ready-to-be-indexed) and `docs/engineering/seo-and-accessibility.md`. | Set to `1` in Vercel once the launch checklist in `docs/engineering/seo-and-accessibility.md` is done. |
| `DATABASE_URL` | Required for accounts/planner | Neon/Postgres connection string used by Drizzle and Better Auth. Not needed for the public site or CI's unit tests. | Create a Neon project and copy the connection string from Neon → Connection Details. |
| `BETTER_AUTH_SECRET` | Required for accounts/planner | Secret used by Better Auth for sessions. | Run `openssl rand -base64 32` and paste the result. |
| `BETTER_AUTH_URL` | Recommended for accounts/planner | Canonical application URL used by Better Auth; use the deployed origin in production. | Set to your deployed origin. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional | Enables the "Continue with Google" buttons and Google OAuth. Email/password remains available without these. | Create a Google OAuth web client in Google Cloud Console and add the callback URL `https://<your-domain>/api/auth/callback/google`. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional | Enables the "Continue with GitHub" buttons and GitHub OAuth. Email/password and Google remain available without these. | Create a dedicated GitHub OAuth App and set its authorization callback URL to `https://<your-domain>/api/auth/callback/github`. Keep this OAuth App separate from the Keystatic GitHub OAuth App because GitHub OAuth Apps accept one callback URL. Request no repository permissions; the app asks only for public profile and email scopes. |
| `GEMINI_API_KEY` | Optional for Neutrino chat | Server-side Gemini API key used by the signed-in study companion. Keep it in Vercel/local server environment variables; never expose it as a `NEXT_PUBLIC_` variable. Chat is limited to 10 requests per account per UTC day (requests made with a student's own key are not counted, with a separate ceiling of 200), and Google's project/model quotas also apply. | Create a key in Google AI Studio and add it to Vercel or `.env.local`. |

Without `DATABASE_URL`, requests to authenticated features fail closed as unauthenticated rather than making the public site unavailable.

Neutrino also needs the latest database migration (`pnpm db:migrate`) for account names, its persistent daily chat limit, saved chats and the planner's calendar feed. See [the Neutrino user guide](content/docs/en/neutrino.mdx) for behavior, limits, error messages and personal-key handling.

---

## V. Content model: writing an editorial

Add a `.mdx` file under `content/editorials/<subject>/`. Frontmatter is validated by `velite.config.ts` at build time:

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string, ≤120 chars | n/a |
| `subject` | `"informatics"` \| `"physics"` \| `"astronomy"` | Must match the folder it's in. The three Keystatic collections enforce this structurally (see [Section VII](#vii-editing-content-in-the-browser-keystatic)). |
| `hook` | string, ≤280 chars | One sentence that makes someone want to read on. |
| `tags` | string[] | Short, lowercase. |
| `principle` | string | The general idea this editorial teaches. Free text on purpose. See [Section XIII](#xiii-current-status-and-open-questions). |
| `errorType` | string, optional | The specific mistake this editorial corrects. Also free text. |
| `vizConfig` | `{ discriminant, value }` | `discriminant` is `"graph-array-stepper"` \| `"trajectory-sandbox"` \| `"orbital-sandbox"` \| `"blackbody-spectrum-comparison"` \| `"relative-period-sandbox"` \| `"celestial-sphere-explorer"` \| `"earth-precession-sandbox"` \| `"composed-scene"` \| `"programmable-scene"` \| `"none"`, and it selects which engine to render. `value` is that engine's own config object; see the engine-by-engine notes below. The first five engines are hand-written per visualisation type; `composed-scene` and `programmable-scene` are authored visually rather than by hand. See [Section VIII](#viii-composed-and-programmable-scenes-the-scene-builder). `"none"` is a legal schema value but a flagged content error in the UI. See FAQ C. There is no separate `vizEngine` frontmatter key: `discriminant` is the sole engine selector, in both the real content files and the Keystatic CMS field config. |
| `publishedAt` | ISO date, year 2020 or later | Earlier dates are rejected at build time as placeholder/test data. |
| `status` | `published` (default) or `draft` | Published is visible to everyone. Draft is visible to editors only (signed in, email in `ADMIN_EMAILS`): it appears in the archive list with a "Draft" badge and opens by direct URL, and is left out of every public list, search, the sitemap and `llms.txt`. Visitors get a 404. |
| `author` | string | n/a |
| `syllabusTopic` | string, optional | A topic `id` from the syllabus for the same subject, linking the editorial into the syllabus pages. See [Section VI](#vi-syllabus-and-materials). |
| `language` | `"en"` \| `"id"` | Language of the original file; defaults to English. A sibling `<slug>.id.mdx` or `<slug>.en.mdx` contains translated reader-facing text. |
| `vizDescription` | string, optional, ≤400 chars | Text equivalent of the canvas visualisation for crawlers, AI tools and screen readers. |
| `practiceLinks` | array, optional | HTTPS practice links with a title and `checkedOn` date. |
| `updatedAt` | ISO date, optional | Date of the latest editorial revision. |
| body | MDX | Everything after the frontmatter. |
| `slug` | *(derived, not frontmatter)* | Taken from the filename and not the title, so retitling a published piece never changes its URL. |

Body is regular Markdown/MDX. Use `$...$` for inline math and `$$...$$` for display math. It is compiled to static KaTeX HTML at build time (see [Section II](#ii-tech-stack-and-hosting)), so no math-rendering JS is shipped to the reader.

Place `<Interactive />` on its own line wherever the visualisation should sit, typically between "the idea" and "the full proof." If you forget it, the visualisation still renders (right after the hook, with a small notice) rather than silently publishing an editorial with no interactive. See FAQ B for exactly why it's built this way. Placing the tag yourself just gives you control over where it lands, which reads better.

Real, complete examples to copy from:

- `content/editorials/informatics/binary-search-on-answer.mdx` (`graph-array-stepper`)
- `content/editorials/physics/projectile-range-symmetry.mdx` (`trajectory-sandbox`)
- `content/editorials/astronomy/eccentric-transit-duration.mdx` (`orbital-sandbox`)
- `content/editorials/astronomy/why-classical-blackbody-radiation-fails.mdx` (`blackbody-spectrum-comparison`)
- `content/editorials/astronomy/why-a-sidereal-day-is-shorter.mdx` and `content/materials/astronomy/sidereal-synodic-periods.mdx` (`relative-period-sandbox`)
- `content/materials/astronomy/celestial-sphere.mdx` (`celestial-sphere-explorer`, five placements)
- `content/editorials/astronomy/are-you-actually-a-virgo.mdx` and `content/materials/astronomy/precession.mdx` (`earth-precession-sandbox`, one engine, two presentations; drafts)

There is also `content/editorials/informatics/programmable-scene-fixture.mdx` (`programmable-scene`). It is an implementation fixture, not a real editorial: a one-circle program that exists to prove the engine round-trips end to end. It is a draft with a placeholder author and is excluded from public archive surfaces. No editorial uses `composed-scene` yet.

### `vizConfig` by engine

`graph-array-stepper`: an array with precomputed steps (pointers, highlighted cells, a one-line note per step). Frontmatter is static data, not code, so there's no literal "step function": you write out each step's state directly.

```yaml
vizConfig:
  discriminant: graph-array-stepper
  value:
    array: [2, 4, 6, 8, 10]
    steps:
      - pointers: { lo: 0, hi: 4, mid: 2 }
        highlight: [2]
        note: "What's happening at this step."
```

`trajectory-sandbox`: adjustable initial speed/angle, animated on a canvas. `physicsType` selects a named physics function from a small registry in `components/viz/trajectory-sandbox/physics-functions.ts` (same reason as above: frontmatter can't hold a real function). Currently only `"projectile"` exists; adding a new scenario means adding one entry to that registry.

```yaml
vizConfig:
  discriminant: trajectory-sandbox
  value:
    physicsType: projectile
    gravity: 9.8
    initial: { speed: 20, angleDeg: 45 }
    speedRange: [5, 40] # optional slider bounds
    angleRange: [5, 85]
```

`orbital-sandbox`: eccentricity + mass ratio sliders driving a Kepler-accurate orbit and a simplified, clearly-labelled-as-schematic transit light curve (periapsis-aligned transit; see the astronomy example for the derivation and its stated limits). Eccentricity must satisfy `0 ≤ e < 1`; `semiMajorAxisPx` and `periodSeconds` must be positive.

```yaml
vizConfig:
  discriminant: orbital-sandbox
  value:
    eccentricity: 0.3
    semiMajorAxisPx: 130
    periodSeconds: 6
    massRatio: 0.05 # optional, default 0.05
    transitDepth: 0.015 # optional, default 0.01
    eccentricityRange: [0, 0.9] # optional slider bounds
    massRatioRange: [0.01, 0.2] # optional slider bounds
```

`blackbody-spectrum-comparison`: the Rayleigh–Jeans law and Planck's law, drawn as spectral radiance per unit wavelength on one logarithmic wavelength axis (a fixed 100 nm to 100,000 nm window, which never reaches zero wavelength). A mode selector shows either law or both, a temperature slider updates both curves and the Planck peak (`λ_max = b / T`), and a cursor (mouse, touch, or the arrow keys on the focused plot) reads both laws and their ratio at any wavelength. The curves are exact evaluations of the closed-form equations, not a schematic; the y-axis range comes from both curves at the current temperature, so switching mode never rescales it. The physics constants and the wavelength window are fixed by the engine. Every config field is optional and only sets the slider: `temperatureK` must lie inside `temperatureRangeK`, the lower bound of the range must be above zero, and `temperatureStepK` must be positive and no wider than the range. The colours come from the theme tokens in `app/globals.css` (`--brand`, `--viz-secondary`, `--card` and so on), read when the canvas draws, so it follows the light/dark switch.

```yaml
vizConfig:
  discriminant: blackbody-spectrum-comparison
  value:
    temperatureK: 6000 # optional, default 6000
    temperatureRangeK: [3000, 12000] # optional slider bounds
    temperatureStepK: 250 # optional, default 250
```

`relative-period-sandbox`: one instrument with two modes, built on the idea that a recurrence interval depends on the reference the motion is measured against. *Earth's day* shows Earth's orbit and an orientation dial with a fixed star reference, a Sun direction and a marked meridian, and derives the mean solar day from the sidereal rotation and orbital periods (`1/τ = 1/τ* − 1/P`). *Planetary orbits* shows two coplanar circular orbits and derives the synodic period (`1/S = |1/P_A − 1/P_B|`). Both are exact evaluations of the closed-form equations under constant mean angular velocities; orbit radii and sizes are schematic and not to scale. Playback runs one synodic cycle in 12 seconds, starts paused, never loops (the relative configuration repeats but absolute longitudes do not) and holds at the end; equal periods have no finite synodic period and the engine says so. Every config field is optional: `mode` (`earth-day` or `planetary-orbits`) chooses the opening mode, `allowModeSwitch` (boolean, default `true`) set to `false` locks the page to that mode and hides the mode selector (the sidereal-synodic material is locked to `planetary-orbits` and the sidereal-day editorial to `earth-day`, so each poses only its own question), and `siderealRotationDays` (0.5 to 2), `earthOrbitPeriodDays` (10 to 1000), `periodADays` (50 to 5000) and `periodBDays` (50 to 10000) set the slider starts; a value outside its slider range is rejected. Two buttons in Earth's day mode jump to the sidereal return and the solar return, because those events are under a degree apart on the dial and the scrubber cannot land on the first. Colours come from the theme tokens, as for the blackbody engine.

```yaml
vizConfig:
  discriminant: relative-period-sandbox
  value:
    mode: planetary-orbits
    allowModeSwitch: false # optional, default true
    periodADays: 365.2564
    periodBDays: 4330.6
```

`celestial-sphere-explorer`: a 3D orthographic view of the celestial sphere with the equatorial, horizontal and ecliptic frames, one star (or a custom RA/Dec), an observer latitude, local sidereal time and the Sun. All geometry is computed as equatorial unit vectors, and the readouts come from the same vectors the picture is drawn from, so they cannot disagree. Epoch J2000; the horizontal frame is the left-handed (N, E, Zenith) triple, azimuth from north through east; azimuth, hour angle's meaning and rise/set are reported as undefined where they genuinely are (zenith, nadir, the poles, circumpolar and never-rising stars). Every config field is optional and range-checked (`obliquityDeg` 0 to 40, `stages.<id>.latitudeDeg/lstMinutes/star/...`; see `components/viz/celestial-sphere-explorer/types.ts`).

*Placements.* One material can place the engine several times. `<Interactive />` with no attribute is the stage-switcher (Tabs over every stage in `vizConfig.stages`); `<Interactive stage="equatorial" />` renders a single stage preset with no tabs. The valid stages are `overview`, `equatorial`, `horizontal`, `ecliptic` and `compare`; an unknown stage, or one missing from `stages`, shows a content error instead of a viewer. Each placement is an independent instance with its own state and mounts lazily when it nears the viewport. `lib/interactive-placements.ts` (checked in `content-integrity.test.ts`) enforces at most one bare tag, no duplicate stage, and that every staged tag names a stage defined in the config.

```yaml
vizConfig:
  discriminant: celestial-sphere-explorer
  value:
    obliquityDeg: 23.4393
    stageSwitcher: true
    defaultStage: overview
    stages:
      overview: {}
      horizontal: { latitudeDeg: 40, lstMinutes: 360 }
```

`composed-scene`: a general-purpose engine: a scene made of reusable element templates (shapes, curves, text, a slider-bound marker, an array-with-pointers widget) instead of one bespoke renderer per visualisation type. Its `vizConfig.value` is a structured object (canvas size, elements, optional controls, optional steps) that's impractical to hand-write in frontmatter, so it's authored visually instead, at `/keystatic/scene-builder`. See [Section VIII](#viii-composed-and-programmable-scenes-the-scene-builder) for the full shape and the authoring workflow.

`programmable-scene`: a scene authored as a small, sandboxed *program* (a recursive `ProgramNode` tree. See `components/viz/programmable-scene/types.ts`) rather than a static config, built visually with a Blockly block editor in the same scene builder. It can be saved straight into an editorial from the builder, like `composed-scene`. See [Section VIII](#viii-composed-and-programmable-scenes-the-scene-builder).

---

## VI. Syllabus and materials

The syllabus is the spine that joins materials and editorials.

- Source of truth. `lib/syllabus/data/{informatics,physics,astronomy}.ts` holds it as structured TypeScript, not MDX. Each subject is a list of sections (theory sections hold linkable topics; practical sections carry only a free-text note) and each topic has a stable `id` and a name in both locales.
- Stable IDs. A material points at a topic with `topic:`; an editorial points at one with the optional `syllabusTopic:`. Never rename a topic `id`; change its `name` instead. `content-integrity.test.ts` fails if either points at a topic that doesn't exist, if a material's `subject` doesn't match its folder, or if two materials claim the same topic.
- One material per topic. Materials are unsigned (no author), have no `principle`/`errorType`, and have no visualisation requirement. Editorials keep all of their rules.
- Adding a material. Create it in Keystatic ("Materials: <subject>") and pick the syllabus topic from the dropdown (so a topic ID can't be mistyped), or add `content/materials/<subject>/<slug>.mdx` by hand with `title`, `subject`, `topic`, `summary` (≤280 chars) and a body. `content/materials/informatics/binary-search.mdx` is the starter example.
- Linking an editorial. Pick a "Syllabus topic (optional)" in the editorial's Keystatic form, or set `syllabusTopic:` in its frontmatter.
- Sources. Each subject has a registry of `sources` (id, short name, issuer, edition, URL, official language, `accessed` date, verification status). The first is the primary source, which the planner, quiz bank, mastery and study timer are built on. Every topic lists the source ids that include it in `in`, with an optional pointer into each in `refs` (for example `{ ipho: "§2.4.3" }`). Labels ("OSN and IPhO", "OSN only", "In the IPhO syllabus; not confirmed in the OSN guide") are generated from that membership, so a third source needs no change to existing topics. A topic is listed under a source only if that source names it; set `accessed` only after a real comparison. Topics that are not in the primary source are international-only: they appear on the syllabus pages but are filtered out of everything planner-side by `getPlannerSyllabus` and friends in `lib/syllabus/index.ts`. Use those, not `getSyllabus`, in any code that feeds plans, quizzes, mastery or the timer.
- Provenance. Each `/syllabus/[subject]` page opens with a "Where this comes from" block per source, shows source badges per topic, and has a client-side filter by source (it only hides rows the server already rendered).
- Languages. Names are stored in both locales. The official wording of a topic is the language of its first source; the other is an unofficial gloss, and the page says so.
- Updates. `/updates` lists dated, typed entries from `content/updates/<date>-<slug>.mdx` (types: syllabus, content, feature, fix, notice), with an RSS feed at `/updates/feed.xml`. Write one when someone who relies on the site would act differently for knowing it. Frontmatter: `title`, `summary`, `date`, `type`, optional `language` (default `en`).
- One language only. An editorial, material or update is written in its `language` (default `en`). Add `<slug>.id.mdx` next to `<slug>.mdx` to translate it; a translation carries only the translated text (title, hook or summary, body, and the visualization caption `vizDescription` and step notes `vizNotes` where the original has them; see `docs/engineering/internationalization.md`). The "not available in your language" notice is derived from what exists (`lib/content-language.ts`), so it disappears by itself once the translation file is added. Fallback pages are `noindex` and canonicalise to the real language. Keystatic does not manage translation files yet: its collections list a translation as an extra, unreadable entry (for example `binary-search-on-answer.id`) beside its original, so edit translations in the file.
- Routes. `/syllabus`, `/syllabus/[subject]`, `/materials`, `/materials/[subject]/[slug]`. The header's "Archive" bookmark groups all three sections (Syllabus, Materials, Editorials), and the sitemap includes the syllabus and materials pages.

---

## VI-b. Documentation pages (`/docs`)

Reader- and contributor-facing documentation lives inside this app, not in a separate site: `content/docs/<locale>/<slug>.mdx`, compiled by Velite into a third collection (`docs`) next to editorials and materials, and rendered at `/[locale]/docs` and `/[locale]/docs/[slug]` with the same header, theme, i18n and design tokens as everything else.

- Adding a page. Create `content/docs/en/<slug>.mdx` with `title`, `description` (≤200 chars, used as the meta description), `section` (`start` | `reading` | `contributing`), optional `order` (lower first) and optional `updatedAt` (ISO date). Don't add a `# H1`, because the page title is the `h1`. `## ` and `### ` headings get anchor ids and an automatic "On this page" list. Link between docs with plain `/docs/<slug>` paths; `content-integrity.test.ts` fails on a link to a page that doesn't exist.
- Translating. Add a file with the same name under `content/docs/id/`. Until then the Indonesian site shows the English page with a translated notice, `lang="en"` on the text, `noindex`, and a canonical pointing at the English URL. The sitemap lists only the language a page exists in.
- Not published here. The developer notes in this repository's top-level `docs/` folder (environment variables, deployment, architecture) are not part of the site. They describe how the deployment is configured and belong on GitHub.

---

## VII. Editing content in the browser (Keystatic)

`/keystatic` mirrors `velite.config.ts`'s schema field-for-field. It has:

- three editorial collections (one per subject, each hardcoded to its own `content/editorials/<subject>/*` path),
- three materials collections (one per subject, `content/materials/<subject>/*`), and
- a `team` singleton backing the About page's team list.

Because each collection hardcodes its subject, a folder/frontmatter subject mismatch is structurally impossible. A floating "+ New visualization" button (added by `app/keystatic/layout.tsx`) appears on every `/keystatic` screen and opens the scene builder's creation flow ([Section VIII](#viii-composed-and-programmable-scenes-the-scene-builder)).

Two storage modes, chosen automatically by whether `KEYSTATIC_GITHUB_CLIENT_ID` is set (`next.config.mjs` mirrors that into `NEXT_PUBLIC_KEYSTATIC_GITHUB_ENABLED`, which `keystatic.config.ts` reads so client and server always agree):

- Local (default, no env vars): edits write straight to your working copy on disk. This is the right mode for local development, and the only mode local development needs. To test it and the signed-in pages without real credentials, see [local Keystatic testing](docs/engineering/local-keystatic-testing.md).
- GitHub (`KEYSTATIC_GITHUB_CLIENT_ID`/`_SECRET`/`KEYSTATIC_SECRET`, and optionally `KEYSTATIC_GITHUB_REPO`, set): edits go through a real GitHub OAuth flow and land as commits on `keystatic/`-prefixed branches of the repo, gated by the logged-in user's actual GitHub repo permissions.

On a deployed build, `/keystatic`, `/api/keystatic/*`, `/api/team-photo` and `/api/scene-builder/*` are only reachable in GitHub-storage mode, and only when `KEYSTATIC_SECRET` is also set. `lib/admin-guard.ts` returns a 404 for all of them otherwise, enforced at the edge in `middleware.ts` (`/keystatic/scene-builder` and `/keystatic/scene-builder/new` need no separate entries there, because they already fall under the `/keystatic` prefix). See FAQ A for why: local-storage mode has no authentication of its own, and a deployed server's filesystem doesn't persist writes between requests anyway, so leaving it reachable in production would serve a live-looking but non-functional CMS to any visitor, and would separately leave the team-photo upload endpoint open to the entire internet the moment `BLOB_READ_WRITE_TOKEN` exists.

Reaching the surface is not the same as being allowed to use it: the team-photo and scene-builder handlers each separately require a signed-in Better Auth user whose email is in `ADMIN_EMAILS`.

Until a GitHub OAuth App is set up for real, editing content in production means editing MDX files directly and pushing, which is how content already works without Keystatic.

---

## VIII. Composed and programmable scenes (the scene builder)

The five hand-written engines in [Section V](#v-content-model-writing-an-editorial) each serve one kind of visualisation. Two further engines cover whatever those don't, and are authored visually at `/keystatic/scene-builder` instead of by hand:

- `composed-scene`: assemble a scene from a fixed library of reusable element templates; the engine (`components/viz/composed-scene/`) interprets that data at render time on a Canvas 2D surface.
- `programmable-scene`: assemble a small program from Blockly blocks; a sandboxed interpreter (`components/viz/programmable-scene/`) runs it every frame and draws the elements it emits, using the same templates and renderer as `composed-scene`.

Both are dynamically imported in `components/viz/viz-engine.tsx` (with `ssr: false`), the same code-splitting treatment as the other five engines.

### Composed scenes

#### The `vizConfig` shape

As with every other engine (see [Section V](#v-content-model-writing-an-editorial)), `vizConfig` is `{ discriminant: "composed-scene", value: {...} }`, and the shape below is `value`:

```yaml
vizConfig:
  discriminant: composed-scene
  value:
    canvas: { widthPx: 400, heightPx: 240 }
    elements:
      - id: sun
        templateId: shape-circle
        label: "Sun"
        params: { x: 60, y: 60, radius: 20, color: blue }
    controls:                    # optional
      - id: radius-slider
        kind: slider
        label: "Radius"
        bindsTo: { elementId: sun, paramKey: radius }
        min: 5
        max: 60
    steps:                       # optional; omitting it means a static scene
      - note: "What's happening at this step (Markdown + KaTeX)."
        overrides:
          sun: { radius: 30 }   # only the params that change this step
```

- `canvas`: a fixed design-space width/height in pixels that every element's coordinates are authored against; the scene derives one uniform scale factor from the actual rendered container width, so a scene composed at one size still renders correctly at another.
- `elements` (required, 1–12, `MAX_ELEMENTS` in `components/viz/composed-scene/types.ts`): each has a stable `id`, a `templateId` naming one of the eleven registered templates below, an optional author-facing `label`, and a `params` object matching that template's own declared parameter schema.
- `controls` (optional): sliders or toggles bound to one element's one param via `bindsTo: { elementId, paramKey }`; a slider can only bind to a numeric param, a toggle only to a boolean one.
- `steps` (optional, 0–20, `MAX_STEPS`): the same authoring shape as `graph-array-stepper`'s `steps`, generalised: each step is an optional Markdown/KaTeX `note` plus sparse per-element `overrides` (only the params that change need to be listed; anything omitted keeps that element's base `params` value).

#### The eleven element templates

Registered in `components/viz/composed-scene/element-templates.ts` (`ELEMENT_TEMPLATES`). Adding a new one means adding one entry there, with no schema change:

| Template ID | What it draws |
| --- | --- |
| `shape-circle` | A filled circle (position, radius, colour). |
| `shape-rect` | A filled rectangle (position, width, height, colour). |
| `shape-line` | A straight line between two points. |
| `shape-arrow` | A line with an arrowhead at its second point. |
| `text-label` | Literal display text, never evaluated as an expression or formula. |
| `curve-linear` / `curve-quadratic` / `curve-sine` | Named curve shapes between/around control points. |
| `curve-points` | A polyline through 2–4 author-placed points. |
| `slider-marker` | A small marker styled specifically as "the thing a slider moves" (distinct from `shape-circle` mainly so the builder's palette carries an obvious "bind a slider to this" card). |
| `array-pointers` | An array-with-pointers widget (up to 8 cells, up to 3 named pointers, one highlighted index). A bounded, Canvas-rendered adaptation of `graph-array-stepper`'s own array visual, for composing it alongside other elements in one scene. |

Every param on every template is a number, a bounded select, a boolean, or short plain text. There is never a freeform formula or expression field, so a composed scene cannot encode arbitrary logic.

### Programmable scenes

A `programmable-scene` config is `{ canvas, program, controls? }`:

```yaml
vizConfig:
  discriminant: programmable-scene
  value:
    canvas: { widthPx: 320, heightPx: 200 }
    program:
      kind: sequence
      body:
        - kind: emitElement
          templateId: shape-circle
          params:
            x: { kind: literal, value: 160 }
            y: { kind: literal, value: 100 }
            radius: { kind: literal, value: 30 }
            color: { kind: literal, value: blue }
    controls: []                 # optional sliders/toggles, read in the program as { kind: input, name: "control:<id>" }
```

- Program nodes. `literal`, `variableGet`, `variableSet`, `input` (`t` for elapsed seconds, or `control:<id>`), `arithmetic` (`+ - * /`), `comparison` (`< <= = >= >`), `boolean` (`and`/`or`/`not`), `if`, `repeat`, `emitElement`, and `sequence`. The type definition in `components/viz/programmable-scene/types.ts` is the reference.
- Sandboxed by construction. The interpreter (`interpreter.ts`) contains no `eval` or `Function` usage (asserted by `no-eval.test.ts`). It runs under bounded work: `repeat` counts are clamped to 64 (`MAX_REPEAT`) before the loop starts, at most 12 elements are emitted per frame (the shared `MAX_ELEMENTS`), and each frame has an evaluation budget of 5,000 AST nodes (`OPERATION_BUDGET`). A program that exceeds the budget keeps its last drawn frame and shows a notice.
- Elements come from the same eleven templates listed above, so `emitElement` can only create things `composed-scene` could draw.
- Blockly stays out of the reader bundle. Blockly is only imported by the authoring UI. `pnpm build` finishes by running `scripts/check-blockly-bundle-isolation.ts`, which fails the build if a Blockly-only marker appears in any reader-facing chunk.

### Validation

`isComposedSceneConfig` (`components/viz/composed-scene/types.ts`) and `isProgrammableSceneConfig` (`components/viz/programmable-scene/types.ts`) are the single guards used wherever the matching config is trusted: by `viz-engine.tsx` before rendering a published editorial, by `lib/scene-builder-write.ts` before writing anything back to a file, and by the scene builder UI before enabling its "Save" button, so what counts as valid is defined once and not reimplemented per call site. For composed scenes they check that every `templateId` is registered, every param matches its template's declared type and bounds, and every `elementId` a control or step references exists.

### The authoring tool: `/keystatic/scene-builder`

An Engine switch at the top selects composed or programmable mode.

Composed mode is a three-pane UI (`components/site/scene-builder/`):

- Palette: add an element from any of the eleven templates (disabled once the 12-element cap is hit).
- Canvas preview + timeline: a live `ComposedScene` render of the current draft, plus a step-by-step timeline editor for adding/reordering/removing steps.
- Inspector: edit the selected element's label and params, bind/unbind sliders and toggles, and edit the current step's per-element overrides.

Programmable mode replaces these with a Blockly block editor and a live `ProgrammableScene` preview of the compiled program. "Save to editorial" is enabled once the program validates.

#### Starting a new visualisation

The floating "+ New visualization" button in `/keystatic` (or `/keystatic/scene-builder/new` directly) asks for a subject, slug, title and engine. It calls `POST /api/scene-builder/new`, which creates a stub editorial (title filled in, every other required field set to a clearly marked `PLACEHOLDER`, `vizConfig` starting on `none`) and then opens the scene builder already targeted at it (`?subject=&slug=&engine=`). The stub is a draft and needs finishing before it is published.

You can also reach the builder from an existing editorial's `vizConfig` field description inside `/keystatic` (pre-filled with that editorial's `?subject=&slug=`), or directly, with its own subject/slug fields as a fallback for retargeting a draft in progress.

> Known limitation. Keystatic's own editorial form can't render the `composed-scene`/`programmable-scene` branches of `vizConfig` (they are empty placeholders there), so an editorial that *already uses* one of them fails to load in the Keystatic form. Create and edit those through the scene builder, and edit their prose in the MDX file directly. Note also that the form's description text for `programmable-scene` still says saving isn't wired up and to copy the output by hand; that text is out of date, because saving works (see below).

#### Saving

Saving posts the draft to `POST /api/scene-builder` (with `engine` set to `composed-scene` or `programmable-scene`), which requires both an authenticated session and an email in `ADMIN_EMAILS` (the same authorisation `/api/team-photo` uses). It then rewrites only the target editorial's `vizConfig` frontmatter key (`{ discriminant: <engine>, value: <the draft> }`). The MDX body and every other frontmatter key are left untouched (verified byte-for-byte against real editorials in `scene-builder-write.test.ts`'s round-trip suite). Which storage path it writes to is chosen by the same signal Keystatic itself uses:

- Local (default, no env vars): writes the change straight to the target file on disk.
- GitHub (`KEYSTATIC_GITHUB_CLIENT_ID` set): commits the change to a brand-new branch (`keystatic/scene-builder-<slug>-<timestamp>`; `keystatic/scene-builder-create-<slug>-<timestamp>` for a new stub) off the repository's default branch. This does not open or merge a pull request automatically. The author still opens a PR on GitHub to publish the change.

GitHub mode needs its own authorisation step first, via a dedicated GitHub OAuth flow (`app/api/scene-builder/github-oauth/{start,callback}/route.ts`, `lib/scene-builder-oauth.ts`). It is separate from both Keystatic's own admin-UI session and Better Auth's session, so that a temporary, deployment-mode-specific OAuth token never needs a schema migration onto the durable user/session tables. It reuses the already-configured `KEYSTATIC_GITHUB_CLIENT_ID`/`KEYSTATIC_GITHUB_CLIENT_SECRET`/`KEYSTATIC_SECRET` variables rather than provisioning new ones, and keeps the resulting GitHub access token in its own short-lived (1 hour), HMAC-signed, `httpOnly` cookie. Hitting a "GitHub authorization required" 401 from either "Save to editorial" or "New visualization" means this step hasn't been done yet (or its token expired). See [`docs/engineering/scene-builder-github-auth.md`](docs/engineering/scene-builder-github-auth.md) for the walkthrough and troubleshooting checklist (also linked from FAQ F below).

Access is gated the same way as the rest of the CMS write surface: `/keystatic/scene-builder`, `/api/scene-builder/*` and the OAuth routes all fall under `middleware.ts`'s admin-surface gate ([Section VII](#vii-editing-content-in-the-browser-keystatic)), so on a deployed build they 404 together with `/keystatic` unless GitHub-storage mode is configured. Each API handler also re-checks the caller's session and `ADMIN_EMAILS` membership per request, the same defence-in-depth pattern `/api/team-photo` uses.

---

## IX. Accounts and study planner

Accounts and the study planner are implemented (Phase 2 core accounts/quizzes, followed by the Phase 3 OSN adaptive study planner). They are entirely optional for visitors: the archive, syllabus, materials and documentation never require an account.

### Accounts and profile

- Better Auth. Email/password authentication, plus Google OAuth when both Google variables (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`) are configured. Sign-in and sign-up live at `/[locale]/login` and `/[locale]/signup`; post-login redirects are validated by `lib/safe-redirect.ts`.
- Account profile (`/[locale]/account`). Signed-in users can view their account name, email address, registration date, connected authentication providers, and role.
- Roles & Permissions (`lib/account-roles.ts`). Accounts are assigned one of two roles based on whether their email is listed in `ADMIN_EMAILS` (`lib/admin-guard.ts`):
  - `Primus Inter Pares`: account email matches `ADMIN_EMAILS`. Has permission to author and edit content in the CMS and scene builder.
  - `Inchoatus`: standard member role for students and regular accounts without administrative write access.
- The auth gate. `middleware.ts` redirects unauthenticated requests under `/[locale]/planner` and `/[locale]/account` to the login page, carrying a `?next=` return path. If `DATABASE_URL` is unset, session checks fail closed (treated as unauthenticated), redirecting rather than throwing unhandled server errors.

### Phase 3 adaptive study planner (`/[locale]/planner`)

The study planner builds an adaptive preparation schedule for the Indonesian olympiad stages (OSN-K, OSN-P, and the national semifinal and final).

#### 1. Onboarding and settings

When a student visits `/planner` for the first time, they complete a guided onboarding flow (`components/planner/planner-onboarding.tsx`):

1. Study Settings (`user_planner_settings`): The student selects their target subject (`informatics`, `physics`, or `astronomy`), target OSN competition stage (`osn_k`, `osn_p`, `semifinal`, `final`), exam year (e.g. 2026 or 2027), available study hours per week (1–80 hours/week), and timezone (default `Asia/Jakarta`). Target exam dates resolve dynamically from `lib/osn-stages.ts`.
2. Topic Self-Ratings (`topic_self_ratings`): The student rates their confidence on each syllabus topic for their subject on a 1–5 scale (1 = "barely know it", 5 = "could teach it", or leave unrated for "no opinion").

Settings and ratings can be updated at any time from the dashboard, which prompts the student to recalculate or regenerate their plan.

#### 2. The adaptive scheduling pipeline

The scheduling pipeline is pure and deterministic except for database I/O (`plan-state.ts` → `plan-scheduler.ts` → `plan-service.ts` → `plan-view.ts` → `plan-db.ts`):

- Bayesian Mastery Estimation (`lib/mastery.ts`). Topic mastery is modelled as a Beta posterior distribution:
  - Self-ratings serve as a weak prior belief.
  - Quiz answers inside the stage's difficulty band (`lib/osn-stages.ts`: OSN-K `basic`–`intermediate`, OSN-P `intermediate`–`advanced`, semifinal `basic`–`advanced`, final `advanced` only) update the posterior. Answers outside the stage band do not contaminate the estimate. What each level means is defined in `docs/engineering/osn-stage-calibration.md`.
  - Mastery decays over time with a 30-day half-life, to account for forgetting.
- Scheduler Algorithm (`lib/plan-scheduler.ts`).
  - Confirmation quizzes: Topics rated high without verified quiz evidence are scheduled first to confirm mastery early; topics rated low are scheduled for confirmation last.
  - Study sessions: Prioritised by marginal gain per hour using the Region of Proximal Learning (RPL) principle.
  - Exam-anchored spaced reviews: A review ladder schedules revisit sessions timed against the target exam date.
  - Pre-exam buffer & final review: A final mixed pass across topics in the days immediately preceding the competition.
  - Daily interleaving: Daily study sessions interleave multiple topics rather than block-studying one topic.
- Feasibility. If the student's weekly hours cannot cover all required study and review sessions, the dashboard shows a banner with the hour shortfall, unplaced topics and skipped review sessions (`skippedReviewCount`).
- Regeneration. Re-running the scheduler preserves completed items, never reschedules completed study, and computes calendar days relative to the student's configured timezone. It runs on explicit user action; banners appear when settings or quiz answers change.
- Deterministic fallback. The Phase 2 uniform even-spread scheduler (`lib/plan-generator.ts`) is retained as a deterministic fallback.

#### 3. Dashboard and session tracking (`PlanDashboard`)

- Displays today's agenda, overdue items, "up next" items, weekly calendars, and topic breakdown.
- Plan items carry specific kinds (`confirm`, `study`, `review`, `final_review`, `buffer`) and human-readable pedagogical explanations (`reason`).
- Manual & automatic completion: Students can check off study and review sessions by hand (`completePlanItem` in `lib/planner-actions.ts`). Passing a topic quiz automatically completes the topic's confirmation item.

#### 4. Topic quizzes and question bank

- Topic pages (`/[locale]/planner/[subject]/[chapter]`). Each topic page links to the relevant editorial (if published) and links to the topic's quiz, which opens as a full page on the practice route (`/[locale]/practice/[subject]/[topicId]`, `components/quiz/quiz-session.tsx`) with answers kept in the browser until they are submitted.
- Quiz bank. Multiple-choice questions are authored in Keystatic (collections `Quiz: Informatics / Physics / Astronomy`, files in `content/quiz/<subject>/`) with difficulty (`basic` / `intermediate` / `advanced`, defined in `docs/engineering/osn-stage-calibration.md` and shown to students above every question) and review status, and synced into Postgres by `pnpm db:seed:quiz`. `/keystatic/quiz-bank` is the admin view of what the database serves: coverage, filters, and an immediate archive/restore switch. See `docs/engineering/quiz-authoring.md`.
- Auto-grading & response recording. Quizzes are submitted to `submitQuizAttempt` (`lib/quiz-actions.ts`). The aggregate score is saved in `quiz_attempts`, while individual answers are recorded in `quiz_question_responses` to feed the mastery estimator. Correct answers are never sent to the client before submission.
- Seeding. `pnpm db:seed` runs `scripts/seed-topics.ts` (populating syllabus topics) and `scripts/seed-quiz-questions.ts` (syncing `content/quiz` into the database, git winning for content; `--prune-legacy` remains available to clean unkeyed questions). Students receive only active questions marked reviewed.
- Simulation. `scripts/simulate-planner.ts` simulates learning trajectories to evaluate scheduler behaviour across hypothetical learner cohorts.

### Database schema

Defined in TypeScript via Drizzle ORM (`lib/db/schema.ts`) and committed under `drizzle/`:

- Auth and abuse prevention: `user`, `session`, `account`, `verification` (Better Auth core), plus `rate_limit`.
- Curriculum: `topics` (linked to syllabus topics and editorial slugs), `quiz_questions`, `quiz_attempts`, `quiz_question_responses`.
- Planner: `study_plans`, `plan_items`, `user_planner_settings`, `topic_self_ratings`.
- Study tools: `study_sessions` (timer and manual sessions), `understood_marks`, `question_retries` (practice retries of missed questions; deliberately separate from `quiz_attempts` so they never feed mastery or plan status), plus a nullable `quiz_question_responses.selected_choice_index`.
- Neutrino and home personalisation: `companion_settings`, `companion_usage`, `companion_chats`, `companion_chat_messages`, and `home_viz_picks`.
- Calendar: `calendar_feeds` for authenticated planner subscriptions and downloads.

#### 5. Study tools: progress, missed questions, timer

Routes: `/[locale]/planner/progress`, `/[locale]/planner/review` (both behind the planner auth middleware) and `/[locale]/timer` (public; saving needs a session). The pure logic lives in `lib/progress.ts`, `lib/misses.ts`, `lib/study-timer.ts` and `lib/study-session.ts`, each with unit tests; the database layers are `lib/*-db.ts` and the server actions are `lib/*-actions.ts`. None of these feed `lib/mastery.ts`.

#### 6. Search, "try it first" and practice links

Search is an in-house index built at build time (`lib/search.ts`, served from `/api/search-index/[locale]`) and scored in the browser (`components/site/search-palette.tsx`, Ctrl/Cmd+K). `<Solution>` (`components/solution-disclosure.tsx`) is the opt-in "try it first" wrapper for editorial MDX. `practiceLinks` on an editorial (`lib/practice-links.ts`) are https-only links with a checked-on date.

---

## X. Internationalisation

Locales live in `messages/id/` and `messages/en/`: one JSON file per feature area (e.g. `common.json`, `home.json`, `viz.json`), the same file names and keys in both. Each file holds whole top-level namespaces; `messages/<locale>/index.ts` merges them (a namespace defined in two files throws) and `messages/index.ts` loads a locale for `i18n/request.ts`. To add a file, create it in both folders and list it in both `index.ts` files; to add a locale, add a folder, an entry in `messages/index.ts` and the locale in `i18n/routing.ts`. `messages-parity.test.ts` checks that the folders mirror each other and that keys, placeholders and JSON object keys are consistent. Every route is locale-prefixed (`middleware.ts` + `i18n/routing.ts`). `id` is the default locale and still gets its own `/id` prefix instead of living at the bare root. (The live deployment is therefore reached at `/en` or `/id`, not at the bare domain.) The `/keystatic`, `/api`, and `/llms.txt` paths are the exceptions and are never locale-prefixed. Syllabus names are stored in both locales inside the syllabus data itself, not in `messages/*.json`.

To add a locale: add it to `i18n/routing.ts`'s `locales` array, add a matching `messages/<locale>/` folder (same files as `messages/en/`, plus its `index.ts`), add it to `loaders` in `messages/index.ts`, and add its names to the syllabus data (`LocalizedText` in `lib/syllabus/types.ts` falls back to Indonesian for any locale without one).

---

## XI. Deploying

The repository is intended to deploy on Vercel and can be deployed with zero required environment variables for the archive, syllabus and materials. The currently reported live deployment is [www.projectcherenkov.dev/en](https://www.projectcherenkov.dev/en); verify that external deployment separately when changing hosting or environment configuration.

1. Push to GitHub. This repo lives at [`github.com/project-cherenkov/project-cherenkov-app`](https://github.com/project-cherenkov/project-cherenkov-app) and is public.
2. Import the repo in [Vercel](https://vercel.com/new). Next.js is auto-detected; no `vercel.json` or custom build command is needed.
3. Deploy. No environment variables are required for the archive, i18n, or MDX pipeline.
4. Set `NEXT_PUBLIC_SITE_URL` to `https://www.projectcherenkov.dev` in Vercel so the sitemap and Open Graph metadata use the deployed origin instead of `localhost`.
5. Optionally enable accounts and the planner with `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`, then run `pnpm db:migrate` and `pnpm db:seed` against the database ([Section IX](#ix-accounts-and-study-planner)).
6. When the repository is connected to Vercel, every PR gets its own preview deploy by Vercel's default behaviour; this is hosting configuration rather than a repository guarantee.
7. CI runs independently of Vercel. `.github/workflows/ci.yml` runs on Node 22: install (frozen lockfile) → `pnpm generate` → lint → typecheck → test → build, on every push and pull request to `main`. The build step includes the Blockly bundle-isolation check. No Phase 2 variables are configured in CI on purpose: the tests are unit tests that need no live database.

Before a fully polished public launch, read `docs/history/deployment-readiness.md` (keeping in mind it is a historical Phase 1 document) and resolve:

- The site is `noindex, nofollow` on every page (`app/[locale]/layout.tsx`) until the launch decisions are settled. The five real editorials currently have named authors; the programmable-scene fixture is a draft and remains excluded. See [Section XIII](#xiii-current-status-and-open-questions) for what is left.
- Whether/when to set up a real GitHub OAuth App (plus `KEYSTATIC_SECRET`) so `/keystatic` and the scene builder become reachable in production ([Section VII](#vii-editing-content-in-the-browser-keystatic)).

The repository and deployment status are external to the codebase. What remains in the tracked project is content polish and the production CMS gate.

---

## XII. FAQ

### A. "Why does `/keystatic` 404 on Vercel until I set up GitHub OAuth?"

Local-storage Keystatic, the default with no env vars set, has no authentication of its own. It's built to be run by whoever is already running `pnpm dev` on their own machine. Nothing stopped it from being reachable on a real deployment too, which is a problem for two separate reasons: a serverless deployment's filesystem doesn't persist writes between requests, so `/keystatic` would present a live-looking but non-functional editing UI to anyone who found the URL; and independently, the team-photo route needs its own session and `ADMIN_EMAILS` authorisation regardless of Keystatic's storage mode.

`lib/admin-guard.ts` closes the deployment exposure at the edge: on a deployed build (`NODE_ENV === "production"`, which Vercel sets for both preview and production deploys), `/keystatic`, `/api/keystatic/*`, `/api/team-photo`, and `/api/scene-builder/*` ([Section VIII](#viii-composed-and-programmable-scenes-the-scene-builder)) all 404 unless `KEYSTATIC_GITHUB_CLIENT_ID` and `KEYSTATIC_SECRET` are set. (Requiring the secret too stops a deployment from enabling GitHub-mode admin access while signing its cookies with a secret that isn't one.) The team-photo and scene-builder handlers then separately require an authenticated user whose email appears in `ADMIN_EMAILS`. Local `pnpm dev` is unaffected by the production surface gate.

### B. "I forgot to add `<Interactive />` to my editorial: what happens?"

The visualisation still renders, right after the hook with a small notice, instead of the editorial silently publishing with no interactive at all. Every published editorial is supposed to ship a working visualisation (see FAQ C for the one exception), so the fallback errs toward "show it somewhere" over "fail silently." Placing `<Interactive />` yourself just controls *where* it lands, which reads better than the automatic placement.

### C. "Why can `vizConfig.discriminant` still be `"none"` if every editorial is supposed to have a visualisation?"

This is a flagged, unresolved conflict between two parts of the original build spec: one line states every published editorial *must* ship a working interactive visualisation; the frontmatter schema section of the same spec lists `"none"` as a legal `vizConfig.discriminant` value. `velite.config.ts` keeps `"none"` as valid at the schema level, so nothing here silently forecloses the option, but `lib/content.ts`'s `hasMissingViz()` treats it as a flagged content error that the UI surfaces and not as a legitimate published state. This is also the state a freshly created "New visualization" stub starts in, which is intended: it's a draft until a scene is saved into it. Which rule should win is still an open question; see [Section XIII](#xiii-current-status-and-open-questions).

### D. "Why are `principle` and `errorType` free text instead of a fixed list?"

The taxonomy isn't finalised yet, and there isn't enough real content to know what the actual vocabulary should be. Tightening these to a `z.enum([...])` in `velite.config.ts` before that's known would mean guessing at categories instead of deriving them from what gets written. Once there are enough real editorials to see the real vocabulary, `velite.config.ts` is the only file that needs to change.

### E. "Is the site ready to be indexed?"

The code is ready; the switch is still off. Every page ships `noindex, nofollow` until the environment variable `NEXT_PUBLIC_ALLOW_INDEXING` is set to `1` (it replaces the old hard-coded `robots: { index: false, follow: false }` in `app/[locale]/layout.tsx`, so going live no longer needs a code change). Even with it on, account/login/signup/planner pages stay `noindex`, and draft, fixture or placeholder-author content is excluded from the sitemap and `/llms.txt`. The five real editorials currently have named authors, so they can become indexable once the launch switch and remaining checklist decisions are complete. `docs/engineering/seo-and-accessibility.md` has the full pre-launch checklist.

### F. "Why do I see 'GitHub authorization required...' in the scene builder even though I'm already logged into `/keystatic`?"

Because Keystatic's own login and the scene builder's own GitHub access are two separate OAuth handshakes by design ([Section VIII](#viii-composed-and-programmable-scenes-the-scene-builder)), so being logged into `/keystatic` does not also authorise the scene builder. Follow the link the error itself shows ("Authorize with GitHub"), or see [`docs/engineering/scene-builder-github-auth.md`](docs/engineering/scene-builder-github-auth.md) for the full walkthrough and a troubleshooting checklist if it still doesn't go through. The authorisation is also time-limited (1 hour), so seeing this again later isn't a regression.

---

## XIII. Current status and open questions

- The repository and deployment URLs recorded here are external project metadata; verify their visibility and availability independently of the tracked code. The default locale is served under a locale prefix, not at the bare site root.
- Built: the editorial archive with seven visualisation engines (five purpose-built engines plus composed and programmable scenes); the syllabus and materials sections; in-app documentation (`/docs`); Keystatic editing; the scene builder (composed and programmable modes, with save and "New visualization"); user accounts and profile with role resolution (`/account`); the Phase 3 OSN adaptive study planner with onboarding, topic self-ratings, Bayesian mastery estimation, feasibility feedback, spaced reviews, topic quizzes, response tracking, and fallback evenly-spread planning; and multiple-choice quiz authoring in Keystatic (git-backed, with review status) plus an admin view at `/keystatic/quiz-bank` for coverage and the archive/restore switch.
- Security status: a `Content-Security-Policy-Report-Only` header is shipped, but it does not block requests yet. The checked-in quiz bank is bootstrap data only; seeding inserts missing questions and does not overwrite admin edits. Only reviewed, non-archived questions are served to students.
- Planner and calibration placeholders: `MASTERY_PARAMS` (`lib/mastery.ts`), `SCHEDULER_PARAMS` (`lib/plan-scheduler.ts`), `STAGES[*].masteryTarget` (`lib/osn-stages.ts`), and 2027 stage dates are sensible starting placeholders awaiting calibration on real student performance. Topic `effort` is currently default-medium for all syllabus topics.
- Content is thin. There are five real editorials plus one implementation fixture, and two materials (`binary-search` and `sidereal-synodic-periods`). Of the syllabus, informatics and astronomy have materials; physics does not yet. The quiz bank currently has 51 draft questions for physics (one per topic and difficulty), plus one starter question each for informatics and astronomy.
- About page. `content/team/index.json` has four entries and all four render on the page. The entry named "placeholder" ("the holder of place") is intentional: a small joke and a sign that people made this. Do not remove it or treat it as content to resolve; it has no contact line on purpose. The project contact email is set, so the `[PLACEHOLDER: contact inquiries TBD]` fallback in `messages/*.json` no longer shows. The About page says what the project is; the reasoning behind its look and tone is at `/docs/philosophy`, which is awaiting the owner's review before it merges to `main`. The site stays `noindex`/`nofollow` unless indexing is enabled through the documented environment switch.
- Physics syllabus source. `lib/syllabus/data/physics.ts` records the source label, `OSN 2026` edition, and URL. Its comment states that the lists have not yet been compared with the 2026 PDF because the PDF host blocks automated access, so `accessed` remains unset.
- Keystatic and the scene builder stay gated behind GitHub OAuth in deployed builds, and remain unavailable unless `KEYSTATIC_GITHUB_CLIENT_ID` and `KEYSTATIC_SECRET` are configured.
- The `vizConfig.discriminant: "none"` schema-vs-spec conflict (FAQ C) and the free-text `principle`/`errorType` taxonomy (FAQ D) are both still open.
