# Working on audio-scraper

Finds the songs played in radio shows and DJ mixes (mainly Mixcloud) and shows per-show
tracklists and statistics. `README.md` explains how everything works; read the part you are
about to change. Ideas for later are in `docs/ideas.md`.

| Part | What | Stack |
|---|---|---|
| `pipeline/` | lists episodes, downloads audio, recognizes songs, loads Postgres | Python 3.14, uv, Typer, psycopg |
| `site/` | the public site, reading the database | Next.js 16, React 19, Tailwind, shadcn/ui, next-intl, Drizzle |

Local services: Postgres 18 in Docker on `localhost:5440` (`docker compose up -d db`); the
dev database is `audio_scraper`, the site's test data `audio_scraper_fixtures`. The dev site
runs on port 3200. The user runs the dev site, backfills and loads themselves.

## Commands

`scripts/check.sh` runs everything CI runs, in order (`scripts/check.sh pipeline` or `site`
for one part). Run it before calling work done. The parts on their own:

```sh
# pipeline/
uv run ruff format . && uv run ruff check . && uv run ty check && uv run pytest

# site/
pnpm check                      # Biome, TypeScript, Vitest (unit and database tests)
pnpm db:fixtures && pnpm build && pnpm e2e   # Playwright, against a production build
                                # with DATABASE_URL pointing at audio_scraper_fixtures
```

Commit hooks (prek: ruff format, ruff check --fix, ty, Biome, tsc) only format and lint; the
tests, schema check, build and e2e run in CI and `scripts/check.sh`. Never skip a hook.
`.claude/settings.json` blocks reading real `.env` files, `git push`, and destructive SQL
against the dev database (`.claude/hooks/guard-sql.py`); don't work around them, ask. After
each edit, `.claude/hooks/lint-edited-file.py` formats and lints that file and hands back
what it can't fix: fix it before moving on.

## Skills

Project skills in `.claude/skills/`. Load the matching one before starting that work:

- **`add-migration`**: before any change to the database schema (tables, columns, views,
  grants) or `pipeline/src/audio_scraper/db/migrations/`.
- **`add-site-query`**: before adding or changing a site query (`site/src/<feature>/queries.ts`).

`site/AGENTS.md` is written by `next dev`; leave it as it is. This Next.js is newer than
most training data: read `site/node_modules/next/dist/docs/` before using a Next API.

## How data flows

- **One writer.** Only the pipeline writes to Postgres. The site reads, as a login that can
  only read; never add a write to the site.
- **Files are the source of truth.** `analyze` writes JSON under `pipeline/data/runs/`; `load`
  upserts it into Postgres and is safe to repeat. Fix data by fixing the pipeline and
  reloading, never by editing rows by hand.
- **Migrations are plain SQL** in `pipeline/src/audio_scraper/db/migrations/`, applied by
  `load`. Add a new numbered file; never edit one already applied. Don't use drizzle-kit
  generate or migrate: Drizzle only reads.
- **The site's schema is pulled, not written.** After a migration, `pnpm db:pull` updates
  `site/src/db/schema.ts`; `pnpm db:check` fails when it is stale. Site queries are plain
  SQL, so each one has a database test.
- **Tests never touch real data.** Pipeline database tests create and drop their own
  database; site tests use their own database and login. Never point a test, a migration
  or a destructive command at `audio_scraper`.
- **Tests never call real services.** Use the fakes and fixtures in `pipeline/tests/`.

## Outside services

- Go through the shared HTTP client (`pipeline/src/audio_scraper/http.py`: timeout, user
  agent, retries) and the throttle (`throttle.py`), which backs off when a service refuses.
- Never get around a service's limits: no extra accounts, rotating IPs, or unofficial
  wrappers to beat rate limits or trials (Shazam, ACRCloud and any other).
- Song recognition is free (Shazam plus a local fingerprint index) unless the user decides
  otherwise.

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

## Secrets and personal data

- Don't print or commit secrets. `.env*` files are git-ignored; read the `*.example` files
  for variable names. Ask before changing a real `.env` file.
- Keep personal details (names, emails, accounts) out of code, docs and commits.

## Git

- Work on `main`, one logical commit at a time, with a message that says what and why.
- No AI attribution in commits or PRs (no `Co-Authored-By`, no "Generated with").
- Never push, force-push or open a PR unless the user asks. A push to `main` deploys the
  site once CI passes.
- Don't declare work done until the checks for the part you changed pass; say plainly what
  was run and what wasn't.
