# Working on on-air

Finds the songs played in radio shows, DJ mixes and bands' concerts, and shows per-show and
per-band tracklists and statistics. `README.md` explains how everything works; read the part
you are about to change. Ideas for later are in `docs/ideas.md`.

| Part | What | Stack |
|---|---|---|
| `pipeline/` | lists episodes, downloads audio, recognizes songs, loads Postgres | Python 3.14, uv, Typer, psycopg |
| `site/` | the public site, reading the database | Next.js 16, React 19, Tailwind, shadcn/ui, next-intl, Drizzle |

Local services: Postgres 18 in Docker on `localhost:5440` (`docker compose up -d db`); the
dev database is `audio_scraper`, the site's test data `audio_scraper_fixtures`. The dev site
runs on port 3200. The user runs the dev site, backfills and loads themselves.

## Commands

`scripts/check.sh` runs everything CI runs, in order (`scripts/check.sh pipeline`, `site` or
`semgrep` for one part). Run it before calling work done. The parts on their own:

```sh
# pipeline/
uv run ruff format . && uv run ruff check . && uv run ty check && uv run pytest

# site/
pnpm check                      # Biome, TypeScript, Vitest (unit and database tests)
pnpm db:fixtures && pnpm build && pnpm e2e   # Playwright, against a production build
                                # with DATABASE_URL pointing at audio_scraper_fixtures and
                                # e2e/sign-in.env loaded (scripts/check.sh does both)
```

Commit hooks (prek: ruff format, ruff check --fix, ty, Biome, tsc) only format and lint; the
tests, schema check, build and e2e run in CI, `scripts/check.sh` and the user's pre-push hook.
Never skip a hook.
`.claude/settings.json` blocks reading real `.env` files, `git push`, and destructive SQL
against the dev database (`.claude/hooks/guard-sql.py`); don't work around them, ask. After
each edit, `.claude/hooks/lint-edited-file.py` formats and lints that file and hands back
what it can't fix: fix it before moving on.

## Skills

Project skills in `.claude/skills/`. Load the matching one before starting that work:

- **`add-migration`**: before any change to the database schema (tables, columns, views,
  grants) or `pipeline/src/on_air/db/migrations/`.
- **`add-site-query`**: before adding or changing a site query (`site/src/<feature>/queries.ts`).

`site/AGENTS.md` is written by `next dev`; leave it as it is. This Next.js is newer than
most training data: read `site/node_modules/next/dist/docs/` before using a Next API.

## How data flows

- **One writer of the data.** Only the pipeline writes the shows, concerts and songs. The site
  reads them as a login that can only read. Its one write is visitors' concert marks and
  favorites, through a login that can write only `concert_marks` and `favorites`, from
  `site/src/marks/` alone; never add another.
- **Files are the source of truth.** `analyze` writes JSON under `pipeline/data/runs/`; `load`
  upserts it into Postgres and is safe to repeat. Fix data by fixing the pipeline and
  reloading, never by editing rows by hand.
- **Migrations are plain SQL** in `pipeline/src/on_air/db/migrations/`, applied by
  `load` (local databases only), `migrate`, and the deploy before each build. Add a new numbered file; never edit one already applied. Don't use drizzle-kit
  generate or migrate: Drizzle only reads.
- **The site's schema is pulled, not written.** After a migration, `pnpm db:pull` updates
  `site/src/db/schema.ts`; `pnpm db:check` fails when it is stale. Site queries are plain
  SQL, so each one has a database test.
- **Tests never touch real data.** Pipeline database tests create and drop their own
  database; site tests use their own database and login. Never point a test, a migration
  or a destructive command at `audio_scraper`.
- **Tests never call real services.** Use the fakes and fixtures in `pipeline/tests/`.
- **Test what matters, not everything.** Test what would hurt if it broke (data, sign-in and
  permissions, what people rely on) and the common cases, not every input or helper: one test
  per behaviour, a flow over many tiny tests, no unlikely edge cases or trivial code. A suite
  that tests everything grows slow and unmaintainable; merge or drop tests that only repeat
  others.
- **Test rows come from shared builders** in `site/src/testing/` (`songStat`, `liveSeries`,
  `concertSummary`, …): the test names only the fields it checks, so a new column is one edit.

## Outside services

- Go through the shared HTTP client (`pipeline/src/on_air/http.py`: timeout, user
  agent, retries) and the throttle (`throttle.py`), which backs off when a service refuses.
- Never get around a service's limits: no extra accounts, rotating IPs, or unofficial
  wrappers to beat rate limits or trials (the recognizers, the concert service and any
  other).
- Song recognition is free (a free recognizer plus a local fingerprint index) unless the user
  decides otherwise.

## Code

- Modern, modular, DRY; small files with one job each. New sources plug in as a `Source`,
  new recognizers as a `Recognizer`.
- Types all the way: no `Any`, `any`, `# type: ignore` or `@ts-ignore` to silence a checker.
- Comments and logging: read `docs/comment-style.md` before writing or editing code, every
  time. It is short, and it is the only place those rules are written down.
- Site: every interface text in `site/messages/en.json` (ICU, next-intl; the Biome rule in
  `site/lint/interface-text.grit` rejects literal words in JSX); light and dark
  themes; pages work on phones; loading states for anything fetched.
- Ask before adding a dependency.
- The site shares its setup with `~/dev/app-template` (github.com/sle314/app-template).
  When you build something any app from it would want (a check, a lint rule, a component
  pattern, a test helper, a rule in these docs), port it there too, as its own commit in that
  repo, with nothing of on-air's data or names; say in your report what you ported or left.

## Site components

A component's logic and its look live in separate files, side by side in its feature
folder. For `panel-details.tsx`:

- `panel-details.tsx` puts the parts together. Each component in it gets its texts
  (`useTranslations`, or `getTranslations` when it is async), any React context
  (`use(Context)`), and everything else from one call named after it: `usePanelDetails()`
  from `use-panel-details.ts` if it needs state or effects, otherwise, when there is
  anything to work out, `panelDetailsView(…)` from `panel-details.helpers.ts`, given what
  it awaited or was handed, client or server alike. Its body and JSX only map lists to
  elements, branch on a flag or a missing value it was handed, and pass props on, handlers
  included; an inline callback that only binds a value to a handler is fine
  (`onClick={() => select(row.id)}`). No state, effects, router calls, comparisons,
  arithmetic, string building, reshaping data (the hook or view function returns it
  ready), `className` or `style`.
- `panel-details.style.tsx` holds its style components: small components named for their
  role (`PanelTitle`, `RetryButton`, not `GreySmallText`), each putting the Tailwind
  classes on one element. Differences are props (`<Bar empty />`, `<Swatch series={2} />`,
  with the class lookup in the style file), never a `className` passed in. No hooks,
  `"use client"`, `await` or database imports. Only its own `panel-details.tsx` imports
  it; a route's style file only that route's files.
- `use-panel-details.ts` holds the state, effects, refs, router calls and anything worked
  out from them, and returns named values and handlers (`{ isOpen, open, close }`). A
  file with several components has one hook or view function per component, all in its
  one `use-<name>.ts` or `<name>.helpers.ts`.
- Other pure functions and constants go in `<name>.helpers.ts`, or the feature's existing
  module when one fits, with unit tests in `<name>.helpers.test.ts`.

`"use client"` stays on the component that has it. The `shared/ui` primitives count as
style: use their `variant` and `size` directly, and wrap one in a style component as soon
as it needs a class; library parts such as Base UI's `Popover.Popup` too. Route files
still load their data; their markup follows the same rule, in
`<feature>/<route>-page.style.tsx` beside its view functions in `<route>-page.helpers.ts`,
imported only by that route's files (`layout/root.style.tsx`, the root layout's, also
serves the root error and not-found pages). `site/lint/style-file.grit` checks every style
file and `component-file.grit` every other `.tsx` under `site/src` except tests and
`shared/ui`. The rest is left to review.

## Secrets and personal data

- Don't print or commit secrets. `.env*` files are git-ignored; read the `*.example` files
  for variable names. Ask before changing a real `.env` file.
- Keep personal details (names, emails, accounts) out of code, docs and commits.

## The template

on-air shares much of its setup with `app-template` (locally `~/dev/app-template`), which new
apps start from. When something learned here would help any app (a fix to the tooling, hooks,
checks, deploy, security headers or sign-in, or a rule or pattern worth reusing), carry it over
to `app-template` as well: its own commit there, without this app's features, following that
repo's AGENTS.md. Say in your report what was carried over, or why it wasn't.

## Git

- Work on `main`, one logical commit at a time, with a message that says what and why.
- No AI attribution in commits or PRs (no `Co-Authored-By`, no "Generated with").
- Never push, force-push or open a PR unless the user asks. A push to `main` deploys the
  site once CI passes.
- Don't declare work done until the checks for the part you changed pass; say plainly what
  was run and what wasn't.
