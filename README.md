# audio-scraper

Finds the songs played in audio episodes (radio shows, DJ mixes) and builds per-show tracklists
and statistics.

| Part | Stack | Status |
|---|---|---|
| [`pipeline/`](pipeline) | Python 3.14, uv, yt-dlp, Shazam (shazamio), Typer | in progress |
| [`site/`](site) | Next.js 16, Tailwind, shadcn/ui, Drizzle (read-only) | in progress |

## Pipeline

Requires [uv](https://docs.astral.sh/uv/), `ffmpeg` and Docker (for Postgres).

```sh
docker compose up -d db                             # Postgres 18 on localhost:5440
cd pipeline
uv sync
uv run audio-scraper episodes glazbeni-kurikulum   # every episode of a show, and missing weeks
uv run audio-scraper analyze <link-or-file>         # tracklist, compared with the published one
uv run audio-scraper backfill glazbeni-kurikulum   # every episode, newest first; resumable
uv run audio-scraper index                          # fingerprint songs of analysed episodes
uv run audio-scraper load                           # results into Postgres; safe to repeat
                                                    # says what's new (--all lists every change)
uv run audio-scraper load --offline                 # the same, without fetching song details
uv run audio-scraper compare <link>... [--gaps]     # ask ACRCloud too, and show what each found
```

`compare` tries ACRCloud (paid; 14-day trial) on episodes Shazam has already analysed: every clip
the way the analysis asked Shazam, or with `--gaps` only the clips no song Shazam found covers.
It needs an ACRCloud project in `pipeline/.env` (see `.env.example`), keeps every answer under
`pipeline/data/compare/acrcloud/` so no clip is asked about twice, and stops after
`AUDIO_SCRAPER_ACRCLOUD_BUDGET` requests in all (900, under the trial's 1,000). Nothing it finds
goes into the database.

`analyze` takes a link or a file. Links go to the first source that knows them:

| Source | Takes | Show `account` | Published tracklist |
|---|---|---|---|
| `mixcloud` | Mixcloud links | user name | the episode's tracklist |
| `ytdlp` | any site [yt-dlp](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md) supports: YouTube, SoundCloud, Bandcamp… | channel or playlist link | chapters named "Artist - Title" |
| `local` | audio and video files on disk | folder | none |

A show is a TOML file in [`pipeline/shows/`](pipeline/shows): the source and account, the title
words that pick its episodes out of the account, and optionally the weekday it airs on, a
`description` and an `image_url` (pages fall back to the latest episode's artwork). The
backfill deletes audio it downloaded once an episode is done, never your own files.

`analyze` cuts a 12 s clip every 60 s, asks Shazam about each, and joins the matches into plays;
a song needs two matching clips. Results go to `pipeline/data/runs/<source>/<episode>/` as JSON.
Clip results are cached, so an interrupted run resumes where it stopped, and the scan stops on its
own when Shazam keeps refusing. When the source publishes a tracklist, the report scores the
result against it.

Every identified song is also fingerprinted into a local index (`pipeline/data/index/`), from
the stretch of the episode where it played. Clips are checked against it before Shazam, so a song
the show plays again costs no Shazam call. Every 10th clip the index answers is checked with
Shazam as well, which wins and is logged if they disagree (`AUDIO_SCRAPER_INDEX_AUDIT_EVERY`, 0 turns
it off). `index` catches up on episodes analysed before a song was indexed.

`load` applies the SQL migrations in `src/audio_scraper/db/migrations/` and upserts every show,
listed episode and finished run, then says what changed since the last load: new shows, newly
listed and newly analysed episodes, and episodes analysed again whose songs changed (the first
10 of each; `--all` lists them all). The JSON files stay the source of truth, so loading into another
database is the same command with `AUDIO_SCRAPER_DATABASE_URL` pointing at it. A load commits
all at once, so readers never see it half done, and two loads run one after the other. A run whose
files are damaged, or whose data the database rejects, is skipped with a warning and keeps what
it had loaded before; the rest still lands, and the command then exits with an error. A damaged
listing is skipped the same way: its episodes keep their show, and new ones join it on the next
load with a good listing. A damaged cache file of saved answers reads as missing and is set aside
as `<name>.<time>.damaged` instead of being written over; an online load asks again for what it
held, while `--offline` keeps the facts already in the database and exits with an error. Before
loading it
fetches, once each, the details Shazam left out of a scan and the names of credited artists (from
Apple's free lookup); both are cached in `pipeline/data/catalog/`. It also asks MusicBrainz (free,
one request a second) about each song's ISRC, the artists credited on it and, for artists filed
under a state that no longer exists, the places they started in; the answers are kept whole in
`pipeline/data/catalog/musicbrainz/`. The first such load takes about 15 minutes; later ones ask
only about new songs. From them `load` sets each artist's state today (`artists.country`), each
track's first release date (`tracks.first_released`), and each recording's countries
(`recording_countries`): its artists' states, plus Yugoslavia or Czechoslovakia when the song
first came out while its artists' state was part of it (an EKV song from 1986 is Serbia and
Yugoslavia; a song from 2015 by a Croatian band is only Croatia).

Artist photos come from Wikimedia Commons, through the Wikidata item MusicBrainz links each artist
to; each is stored with its author and licence (`artist_images`), and the artist page credits it.
These services fill two roles defined in `catalog/facts.py`, song facts and artist photos, in
shapes that name no service; `fact_sources` in `context.py` is the only place that picks them, so
another service can take a role by implementing it there, without touching the database or the
site.

In the database a song is a `track`: one Shazam entry. Copies of one recording found under
different entries share its `recording` (the `recordings` view has one row each): the same ISRC
makes them one, and without an ISRC so does the exact same artist and title. Covers, live takes,
remixes and remasters stay apart. Copies heard in one stretch are separate plays, so counts of how
often a song aired use the `airings` view: consecutive plays of one recording, with no other song
between them, are one airing (copies split by a long stretch of failed clips still count twice). Artists are credited per track in `track_artists`: the main
artist by Apple id, and the names that follow it in the credit ("Khruangbin & Leon Bridges"),
while a band named with an "&" stays one artist. Artists with the same name are one artist,
since Apple sometimes lists a band under a second id, unless MusicBrainz knows them as
different artists. Artists and songs have pages at slugs made from their names, numbered
(`-2`) when names are shared.

The site should connect as a login role that is a member of `audio_scraper_reader`, which can only
read:

```sql
create role site login password '…' in role audio_scraper_reader;
```

### Layout

```
src/audio_scraper/
├── domain/        models, shows, date and text rules; no I/O
├── sources/       Source protocol + registry; mixcloud/, ytdlp/ and local file sources
├── audio/         download (yt-dlp), ffmpeg, clip schedule
├── recognition/   Recognizer protocol, Shazam, local-first chain, clip scanner
├── fingerprint/   landmark hashing and the local index of songs already identified
├── aggregation/   clip matches → plays
├── evaluation/    plays vs a reference tracklist
├── services/      use cases: list episodes, analyze, backfill, report
├── catalog/       recordings and artist credits; song details and artist names cached
├── db/            Postgres: migrations, upserts, loading runs
└── cli/           Typer commands
```

New services plug in as a `Source` (see `sources/base.py`); new recognizers as a `Recognizer`.

### Checks

```sh
uv run ruff format . && uv run ruff check . && uv run ty check && uv run pytest
```

Database tests create and drop their own database on the local Postgres, and are skipped when it
is not running (in CI they fail instead).

The same checks run as git hooks ([prek](https://github.com/j178/prek), installed with
`uv run prek install`) and in CI.

Settings can be overridden with `AUDIO_SCRAPER_*` environment variables or a `.env` file, e.g.
`AUDIO_SCRAPER_ANALYSIS__STEP_S=20`.

## Site

A Next.js app in `site/` that reads the database the pipeline loads; it never writes to it.

```sh
cd site
pnpm install
pnpm dev                                  # http://localhost:3000
pnpm check                                # Biome, TypeScript, Vitest
```

`src/` is arranged by feature: `artist/`, `song/`, `episode/`, `show/`, `stats/`, `search/`,
`drill/` (rows that open in place) and `countries/` each hold their own components, queries
and helpers; `list/`, `artwork/`, `loading/`, `layout/` and `shared/` hold what several
features use. `app/` keeps only the routes, which stay thin. Tests sit beside the code they
test; those that need the test database are named `*.db.test.ts`.

The site reads as its own login, a member of `audio_scraper_reader`. Copy `.env.example` to
`.env.local` and choose a password; for a server other than the local one, also copy
`.env.admin.example` to `.env.admin` (only the scripts read it, never the site). Then create the
login once with `pnpm db:reader`.

`src/db/schema.ts` is pulled from the database, never edited: the pipeline's SQL migrations stay
the only definition. After changing a migration, `pnpm db:pull` loads the sample runs (`fixtures/`)
into a scratch database through the pipeline's own `load` and pulls the schema from it;
`pnpm db:check` fails when the committed copy differs. Tests load the same sample data into a
database and login of their own; `pnpm db:fixtures` keeps one, `audio_scraper_fixtures`, for
builds and end-to-end tests:

```sh
pnpm db:fixtures
export DATABASE_URL=postgres://audio_scraper_site:<password>@localhost:5440/audio_scraper_fixtures
pnpm build && pnpm e2e                    # Playwright, against the production build
```

Statistics count airings (see above), so a song heard twice back to back counts once. Episodes
still waiting for analysis, or with clips that failed, are shown as such and counted as far as
they go. Every page is built ahead, and every query's result stays cached until `load`
refreshes the site: give the site a `REFRESH_TOKEN` and the pipeline the same value in
`AUDIO_SCRAPER_SITE_REFRESH_TOKEN`, with the site's address in `AUDIO_SCRAPER_SITE_URL`. A load
that cannot reach the site says so and exits with an error; pages then refresh within an hour,
as they also do after the site restarts, which forgets a refresh.
Queries are plain SQL, so the pulled schema does not type them:
the database tests, one or more per query, are what catch a query a migration breaks.

Search folds what is typed exactly as the pipeline folds names (`name_key`), so "balasevic"
finds "Đorđe Balašević". JavaScript has no `casefold` and other word characters, so
`src/search/unicode.generated.ts` holds the pipeline's own answers; after a Python upgrade, rerun
`uv run --project ../pipeline python scripts/unicode-tables.py`. Both sides test the same cases
in `pipeline/tests/fixtures/fold_cases.json`.

Pages describe themselves for search engines and for links shared in chat and social apps:
a title, a description built from their stats, the cover or photo as the image, and on artist
and song pages schema.org structured data. `robots.txt` keeps crawlers out of search results
and the API. Canonical links, full addresses in the cards and `sitemap.xml` need the site's
public address in `SITE_URL`; without it they are left out and the sitemap is empty.

All interface text lives in `messages/en.json` as ICU messages read through next-intl; adding a
language means adding a file with the same keys and choosing the locale in `src/i18n/request.ts`. The theme follows the system, with a toggle in the header.

