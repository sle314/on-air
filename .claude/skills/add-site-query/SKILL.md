---
name: add-site-query
description: Use before adding or changing a database query in the on-air site (a `queries.ts` in a feature folder of site/src/), or any page data that comes from Postgres. Covers plain SQL through Drizzle, caching until the next load, counting radio plays, and the database test each query needs.
---

# Adding a site query

The site only reads. Queries are plain SQL through Drizzle's `sql` template, so the pulled
schema doesn't type them: a database test per query is what catches a migration that breaks
one.

## Steps

1. **Put it with its feature** in `site/src/<feature>/queries.ts` (`episode`, `song`,
   `artist`, `show`, `stats`, `search`). Reuse the shared column lists and joins
   (`SONG_COLUMNS`, `artistsOf`, `creditsOf`, `inScope`, `inList` in `src/db/sql.ts`;
   `SUMMARY_COLUMNS`, `WITH_RUN`, `WITH_SHOW` in `src/episode/queries.ts`) instead of writing
   them again.
2. **Shape**: an exported interface for the row, then

   ```ts
   export async function thing(id: number): Promise<Thing[]> {
     "use cache";
     cacheLoadedData();
     return rows<Thing>(sql`select ... where x.id = ${id}`);
   }
   ```

   `"use cache"` plus `cacheLoadedData()` keeps the result until `load` refreshes the site.
   Values go in as `${...}`, which Drizzle sends as parameters: never build SQL strings by
   hand. Alias columns to camelCase (`e.air_date as "airDate"`) and cast what Postgres would
   return as bigint or numeric (`::int`, `::text`).
3. **Count radio plays, not detections**: how often a song aired comes from the `radio_plays`
   view, where back-to-back copies of one recording count once; radio episodes and shows come
   from `radio_events` and `series`. Don't join the view on a column (Postgres can't push
   that inside it); restrict it with `a.recording = any(array(select ...))` as
   `ONLY_CREDITED_AIRINGS` does, or it builds every airing.
4. **Keep work in SQL**: sorting and limits in the query when the page needs one slice; one
   cached list per show when the page sorts and pages it in many ways (see `showEpisodeList`).
5. **Test it** in `queries.db.test.ts` beside the query, inside
   `describe.skipIf(skipWithoutDatabase)`, against the sample data (`sample-show`, built by
   `site/fixtures/build.py`; `src/testing/sample.ts` looks up its ids): exact rows, order,
   and the edge cases (not analysed, incomplete, guest mixes, missing artwork). If the
   sample data lacks a case, add it there.
6. **Page text** from the result goes through `messages/en.json`; the interface-text lint
   rule rejects literal words in JSX.
7. **Check**: `pnpm check` for the query and its test; `scripts/check.sh site` when a page
   uses it, for the build and the browser tests.
