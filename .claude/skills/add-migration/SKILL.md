---
name: add-migration
description: Use before adding or changing anything in the database schema of audio-scraper (a table, column, index, view, constraint or grant), and before touching pipeline/src/audio_scraper/db/migrations/. Covers the SQL migration, loading, the site's pulled schema, sample data and tests, in order.
---

# Adding a database migration

The pipeline owns the schema. Migrations are plain SQL files, applied in name order by
`audio-scraper load` (on a local database only; a hosted load stops while migrations are
pending), `audio-scraper migrate` and the deploy before each build (`pipeline/src/audio_scraper/db/migrate.py`), each in its own transaction,
and recorded in `schema_migrations`. The site never defines tables; it pulls the schema.

## Steps

1. **Write a new file** `pipeline/src/audio_scraper/db/migrations/NNNN_what_it_does.sql`, the
   next number after the highest one. Never edit a file that's already there: databases that
   already ran it won't run it again.
2. **Make it safe on a full database**, not only an empty one: a new `not null` column needs a
   default or a backfill in the same file; a backfill that needs the pipeline's own rules
   (text folding, keys) is done by `load` instead, with a comment in the SQL saying so (see
   `0007_version_key.sql`).
   The deploy migrates the hosted database before building, while the previous site is still
   live, so keep that site working too: add columns and views first, and rename or drop what
   it reads only in a later push, once the code that stopped reading it is live. A column
   that `load` fills stays empty until the next hosted load: push the site code that reads
   it after that load, or make the site cope with it empty.
3. **Grants.** On the hosted database migrations run as the pipeline's own login
   (`audio-scraper pipeline-login`), which owns the schema but can't create roles: a new role
   has to be made by hand with the admin login first. New tables are readable by the site's
   role through default privileges, set for both logins. A new
   **view** is not: add `grant select on <view> to audio_scraper_reader;` (see
   `0006_airings.sql`). Because of those default privileges every new table is readable by
   the site's login the moment it is created, so a table holding anything the public site
   must not read (tokens, personal data, internal notes) needs
   `revoke select on <table> from audio_scraper_reader;` in the same migration.
4. **Pipeline code**: update the upserts and loading in `pipeline/src/audio_scraper/db/`
   (`upsert.py`, `load.py`, `rows.py`) and the domain models if the data is new.
5. **Pipeline tests** in `pipeline/tests/db/test_load.py`: the data lands and reloads
   idempotently. For a migration that changes existing data, build the old state with
   `apply_migrations_before(conn, "NNNN")`, insert rows, then migrate and assert.
6. **Sample data**: if the site will show the new data, add it to the sample runs with
   `cd site && uv run --project ../pipeline python fixtures/build.py`, so site tests and e2e
   have it.
7. **Pull the site's schema**: `cd site && pnpm db:pull` loads the sample data through the
   current migrations into a scratch database and rewrites `src/db/schema.ts` and
   `relations.ts`. Never edit those by hand. `pnpm db:check` (and CI) fails when they're stale.
8. **Docs**: if the meaning of the data changed, update the database section of `README.md`.
9. **Check**: `scripts/check.sh` runs all of the above's checks, including a fresh load of the
   sample data.

## Don'ts

- No `drizzle-kit generate` or `migrate`: they would start a second migration history.
- Don't fix data by hand in the dev database; fix the pipeline and run `load` again.
- Don't run destructive SQL against `audio_scraper`; a hook blocks it anyway.
