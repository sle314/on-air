# on-air

Finds the songs played in audio episodes (radio shows, DJ mixes) and in bands' concerts, and
builds per-show and per-band tracklists and statistics.

| Part | Stack | Status |
|---|---|---|
| [`pipeline/`](pipeline) | Python 3.14, uv, yt-dlp, ffmpeg, Typer, psycopg | in progress |
| [`site/`](site) | Next.js 16, Tailwind, shadcn/ui, Drizzle (read-only) | in progress |

## Pipeline

Requires uv (the version range is `required-version` in `pipeline/pyproject.toml`), `ffmpeg`
and Docker (for Postgres).

```sh
docker compose up -d db                       # Postgres 18 on localhost:5440
cd pipeline
uv sync
uv run on-air backfill glazbeni-kurikulum     # analyse a show's episodes
uv run on-air load                            # results into Postgres; safe to repeat
```

### Commands

Every command runs from `pipeline/` as `uv run on-air <command>`; `--help` on any of them says
the same as below.

| Command | What it does |
|---|---|
| `episodes <show>` | Lists every episode of a show (a file name in `shows/`) and the weeks that have none, adding those uploaded since the saved listing; `--full` lists every episode again. |
| `analyze <link-or-file>` | Finds the songs played in one episode and scores them against its published tracklist. `--step` and `--clip` (seconds between clips and clip length), `--min-hits` (matching clips a song needs), `--stride` (ask about every Nth clip while a found song plays). |
| `backfill <show>` | Analyses a show's episodes, newest first, skipping finished ones; resumable. `--limit N` (at most N episodes), `--keep-audio`, `--refresh` (list the episodes uploaded since the newest saved one; done on its own when that one is over a week old, the list wasn't read in the past week, and the show had an episode in the past 60 days; on Mixcloud usually one request), `--full` (list every episode again, for renamed or deleted ones), `--retry-given-up` (try episodes that failed 3 times), `--no-catch-up-index` (skip fingerprinting earlier episodes afterwards). |
| `index` | Fingerprints the songs of every analysed episode, so repeats are recognised locally. |
| `load` | Applies the migrations (on this computer only) and loads every show, episode, analysis and band's concerts and albums into Postgres; says what changed. `--offline` (use only song and artist details fetched before), `--all` (list every change, not the first 10), `--accept-removals` (delete a band's concerts gone from its file even when they are more than a few). |
| `migrate` | Applies the migrations not applied yet, loading nothing. |
| `pipeline-login` | Gives the pipeline's own login the schema, so `load` and `migrate` run without the admin login (hosting). |
| `setlists [band]` | Syncs the concerts of the bands in `bands/` (or one) into `data/concerts/`, one file per band. `--full` (read every page, finding setlists edited or deleted further back), `--report` (fetch nothing: what the saved concerts hold and how their songs join the radio's). |
| `compare <link>...` | Asks a second recognition service about episodes already analysed and shows what each found; nothing goes into the database. `--gaps` (only the clips no song was found for). |
| `no-country` | Lists the artists with no country since the last load, most songs first, to set by hand in `artists.toml`. |
| `namesakes` | Lists the artists that share a name but were kept apart, as MusicBrainz knows them by different ids, to check each one's songs. |

`compare` tries a paid recognition service (with a short trial) on episodes already analysed:
every clip the way the analysis asked, or with `--gaps` only the clips no found song covers. It
needs that service's project in `pipeline/.env` (see `.env.example`), keeps every answer under
`pipeline/data/compare/` so no clip is asked about twice, and stops after
`AUDIO_SCRAPER_ACRCLOUD_BUDGET` requests in all (900, under the trial's 1,000). An episode it
can't compare is skipped with its reason and the rest still run; the command then exits with an
error.

### Shows and episodes

`analyze` takes a link or a file. Links go to the first source that knows them:

| Source | Takes | Show `account` | Published tracklist |
|---|---|---|---|
| `mixcloud` | links to the radio-show site it is named for | user name | the episode's tracklist |
| `ytdlp` | links to any site yt-dlp supports | channel or playlist link | chapters named "Artist - Title" |
| `local` | audio and video files on disk | folder | none |

An episode its site gives no date for keeps the date it was first listed or analysed with.

A show is a TOML file in [`pipeline/shows/`](pipeline/shows): the source and account, the title
words that pick its episodes out of the account, and optionally the weekday it airs on, a
`description` and an `image_url` (pages fall back to the latest episode's artwork). The
backfill deletes audio it downloaded once an episode is done, never your own files. Its summary
says why each episode was analysed: not analysed before, clips that failed last time, clips
answered by a fingerprint the index has since found wrong, or changed settings. Episodes it
can't download are listed at the end with their reason, and the command exits with an error.
One that has failed 3 backfills, say a deleted upload, is left alone after that and listed as
not tried, without the error; `--retry-given-up` tries it again (the tries are counted in
`pipeline/data/backfill-failures.json`).

`analyze` cuts a 12 s clip every 60 s, asks the recognition service about each, and joins the
matches into plays;
a song needs two matching clips. Results go to `pipeline/data/runs/<source>/<episode>/` as JSON.
Clip results are cached, so an interrupted run resumes where it stopped, and the scan stops on its
own when the service keeps refusing. When the source publishes a tracklist, the report scores the
result against it.

Every identified song is also fingerprinted into a local index (`pipeline/data/index/`), from
the stretch of the episode where it played. Clips are checked against it before the recognition service, so a song
the show plays again costs no call. Every 10th clip the index answers is checked with
the service as well, which wins and is logged if they disagree (`AUDIO_SCRAPER_INDEX_AUDIT_EVERY`, 0 turns
it off); the index drops that fingerprint only when the service heard another song, not the same artist's
same title filed under another entry or version. After its new episodes, `backfill` catches up on episodes analysed before a song was
indexed, downloading their audio again (`--no-catch-up-index` or `--limit` leaves that out; `index`
does only that). An index fingerprinted an older way is moved to `stale-format-<n>/` inside it on the next
run, keeping the recordings it was told to drop; the catch-up then fingerprints the analysed
episodes again.

`load` applies the SQL migrations in `src/on_air/db/migrations/` (to a database on this
computer; a hosted one is migrated only by the deploy or `migrate`, and `load` stops while it
still needs any) and upserts every show, listed episode and finished run, then says what changed since the last load: new shows, newly
listed and newly analysed episodes, and episodes analysed again whose songs changed (the first
10 of each; `--all` lists them all). The JSON files stay the source of truth, so loading into another
database is the same command with `AUDIO_SCRAPER_DATABASE_URL` pointing at it. A load commits
all at once, so readers never see it half done, and two loads run one after the other. A run whose
files are damaged, or whose data the database rejects, is skipped with a warning and keeps what
it had loaded before; the rest still lands, and the command then exits with an error. A damaged
listing is skipped the same way: its episodes keep their show, and new ones join it on the next
load with a good listing. A band whose concerts or albums file is damaged keeps those concerts
or albums as the last load left them, and counts among the skipped; while it can't be named,
the artists' countries, photos and outside ids stay as loaded too. A damaged cache file of
saved answers reads as missing and is set aside as `<name>.<time>.damaged` instead of being
written over. Until an online load gets an answer to everything it asks, loads keep the
countries, photos and outside ids already in the database and exit with an error; songs whose
artist names are unknown that time keep their credits as they were. Before loading it
fetches, once each, the details the recognition service left out of a scan and the names of
credited artists (from a free music store lookup); both are cached in `pipeline/data/catalog/`.
Every compilation credit ("Various Artists", "VA", "ExYu VA", "Razni izvođači") loads as one
artist, Various Artists, and a name of several words sent in capitals ("JIMMY STANIĆ") is written
normally, abbreviations such as MF or YU kept; one word in capitals (ABBA) is left as it is
(`pipeline/src/on_air/catalog/artist_names.py`).
After three failed detail requests in a row the recognition service counts as down, and the
songs left wait for the next load; an online load that didn't get every answer says so.
It also asks an open music database (free, one request a second) about each song's ISRC, the artists credited on it and, for artists filed
under a state that no longer exists, the places they started in; the answers are kept whole in
`pipeline/data/catalog/musicbrainz/`. The first such load takes about 15 minutes; later ones ask
only about new songs, and once more about an ISRC whose saved answer predates asking for its
releases too. From them `load` sets each artist's state today (`artists.country`), each
track's first release date (`tracks.first_released`) and the state that first release came out
in (`tracks.first_released_in`: only when every release that day came out in one state,
Yugoslavia or Czechoslovakia included, and the releases listed reach back to the first one;
none for a worldwide release). The music database often has the song as a reissue's or compilation's
recording, first out years later: when the scan's year is earlier, or the database has no date,
that year (from 1900 to this one) is the first release and it is placed nowhere. A song without
an ISRC is searched by its artist and its title without the parts naming a version ("feat. …",
"- 2011 Remaster", "(Live)"), so the original is among what comes back; so is each song a band
played live that no radio aired under the same artist and title. A song found by
search (up to 100 recordings; one saved from when searches asked for 25 and found that many is
asked again) takes the first released of the studio takes (not a live one, a DJ mix or a video,
by its description or its own title, unless our title says so), within a year the one on the
most releases; its first release is still the earliest day of that year any of them came out (a
single months before the album). Then `load` sets each recording's countries (`recording_countries`): its artists'
states, plus Yugoslavia or Czechoslovakia when the song first came out while its artists' state
was part of it; an artist takes such a former state only from its own state (an EKV song from
1986 is Serbia and Yugoslavia; a song from 2015 by a Croatian band is only Croatia). Our artist
is the one the music database credits on the same song under the same name, compared loosely (case,
accents, "&" or "and", a leading "The"), or in the same place among as many credits when the two
names may be one artist's: written in different scripts ("Екатарина Велика", "Ekatarina Velika")
or sharing a word or its start ("Kae Tempest", "Kate Tempest"), never two unrelated names (a duo
credited where the store names one of its members). An artist no song of its own ties that way, such as
a singer credited only with their band or an artist known only from the songs a band covered live,
is the one credited under its name on other songs found by ISRC when that name means one artist
there, else the one a search by name finds, only when the database ranks it
clearly above any namesake; a credit of several artists as one ("Neil Young & Crazy Horse") gets a
state only when they all share it. A wrong country is worse than none, so an unsure name gets none.
An artist the music database knows but places nowhere gets its state from an open knowledge
base, through the item the database links it to (saved in
`pipeline/data/catalog/wikimedia/places.json`): its own country
(origin, citizenship) when that names one state that exists today, else the state today of where
it began (where a band formed, where a person was born), again only when that is one state.
An item that gave no state is asked again on each load, as the knowledge base gets filled in.
An artist neither the music database nor a search by name knows, when
`AUDIO_SCRAPER_DISCOGS_TOKEN` is set, is looked up in a record collectors' database through one of
its songs: a release with that song credits one artist under its name (else none is taken), and the
knowledge base's link to that artist gives the item, and so its state, as above. Only who is
credited where is kept (in `pipeline/data/catalog/discogs/`); nothing that database writes reaches
the site.
For the artists this misses, `on-air no-country` lists those with no country after the last
load, and [`pipeline/artists.toml`](pipeline/artists.toml), kept by hand, gives one its MusicBrainz
id (used before any search, for an artist no song of its own ties) or its country outright
(for one neither the music database nor the knowledge base places), or several for a band whose
members come from more than one state, each counted as its country; the next load uses it.
Each band with saved concerts is picked by the MusicBrainz id its file in `pipeline/bands/` names,
as an artists file entry would be (the artists file wins), so a band that never aired,
credited on no radio song, still gets its facts and photo.

Each artist gets one picture, through the knowledge base item the music database links it to:
the band's logo when the open image library has one (only free logos are kept there), else the
press photo a music streaming service has for the artist id the knowledge base gives (an
exact id, so no name is guessed at; credited with a link to the service), else a photo from the
open image library. Each is stored with what crediting it takes and whether it is a logo
(`artist_images`), and the artist page credits it. The site draws a logo whole on white, as it
is often lines on nothing, and a photo filling its frame.
A song's cover is the front of its single, else of the studio album or EP it first came out on
(never a compilation's or a live album's), from the music database's open cover archive,
through the song's recording there (`recording_covers`); else the cover its scan came with,
which is often a compilation's.
A song with no cover, as most songs known only from setlists, shows the photo of its first
credited artist that has one instead, credited on the song's own pages; its preview and search
data keep to real covers.
These services fill the roles defined in `catalog/facts.py`, song facts and covers, artist photos and places, in
shapes that name no service; `fact_sources` in `context.py` is the only place that picks them, so
another service can take a role by implementing it there, without touching the database or the
site.

In the database a song is a `track`: one entry of the recognition service. Copies of one recording found under
different entries share its `recording` (the `recordings` view has one row each): the same ISRC
makes them one, and without an ISRC so does the exact same artist and title. Covers, live takes,
remixes and remasters stay apart; where two recordings carry the very same artist and title (a
live album or reissue under its own ISRC), the site names each one's album and year. Shows and bands
are `series` (`kind` `radio` or `live`) and their episodes and concerts `events` (`kind` `radio`
or `concert`). Copies heard in one
stretch are separate `detections`, so counts of how often a song aired use the `radio_plays`
view: consecutive detections of one recording, with no other song between them, are one airing
(copies split by a long stretch of failed clips still count twice). Radio pages read
`radio_series`, `radio_events` and `radio_plays`, so concerts are never counted as radio. A
concert's songs that count are `live_plays`; `plays` holds radio and live plays together, each
with `ord`, its order within its event (the time for radio, the place in the set live), and
`counted_events` the events that count (radio episodes once analysed, concerts with a known
song). Radio and live counts never add together. Artists are credited per track in `track_artists`: the main
artist by the music store's id, and the names that follow it in the credit ("Khruangbin & Leon Bridges"),
while a band named with an "&" stays one artist: a name the store or the music database knows as
one artist ("Calexico & Iron & Wine" is Calexico and Iron & Wine) is not split, and a credit
without the store's id is split only into artists known that way. Names the store keeps apart
though they are one band ("Pips" and "chips & Videoclips") are given its one name in the
`[same]` part of `pipeline/artists.toml`, and names credited beside artists that are none (a
label, a songwriter) are left out of the credit through its `[not_an_artist]` part. Artists with the same name are one artist,
since the store sometimes lists a band under a second id, unless the music database knows them
as different artists. Artists and songs have pages at slugs made from their names, numbered
(`-2`) when names are shared; a slug once given stays, even when the name changes or a namesake
arrives later. An artist or song merged into another hands its slug on when that one has none;
slugs of those gone otherwise are kept in `retired_slugs`, never given to anyone else, and
return to the same artist or recording if it comes back.

### Bands and concerts

A band is a TOML file in [`pipeline/bands/`](pipeline/bands): its `slug` (its artist's address
on the site), its `mbid` (the band's MusicBrainz id, which picks the band rather than a name) and
optionally `[titles]`, mapping a song title as the concert listings write it to the title it
should read.

```toml
slug = "the-sample-band"
mbid = "00000000-0000-4000-8000-000000000001"

[titles]
"1st Song" = "First Song"
```

`on-air setlists` syncs each band's concerts from a concert service into
`pipeline/data/concerts/<band>.json`. It is our own format and names no service: the band's name and id, when it was synced, and every concert newest first,
each with its id, date, venue (with its city, state and country code), tour, note and sets; a
set has its name, which encore it is if any, and its songs in order, each with its title, whose
song it is when a cover, whether it played from tape, a guest and a note. Anything written in
this format loads the same way, wherever it came from. The sync keeps the notes on songs
("Tour debut", "Acoustic") but not the notes on a whole concert, which are for concerts written
by hand: a sync over an older file drops those it held, and a load reads none from a synced file.

Concerts written by hand go in `pipeline/data/concerts/<band>.local.json`, in the same format
(`mbid` and `synced_at` may be left out), which no sync touches. A load adds its concerts to the
synced ones, and one with the id of a synced concert takes its place, so a correction outlives
every sync. Concert ids must differ across all bands (say `<band>-<date>`). A band whose concerts
are all written by hand sets `sync = false` in its band file, and the sync leaves it out.

The sync needs the service's API key in `pipeline/.env` (see `.env.example`) and never sends more
than `AUDIO_SCRAPER_SETLISTFM_DAILY_BUDGET` requests (1,400) in any 24 hours, counted in
`pipeline/data/setlists/`. Besides the concerts it keeps only each listing's version, in
`pipeline/data/setlists/<band>/versions.json`, so the next sync stops at the first page with
nothing new (a refresh usually costs a request or two); `--full` reads every page, which also
finds listings edited or deleted further back. The file is replaced only once a sync finished
and found every concert the service counts; otherwise the old file stays and the command exits
with an error. Pages already read wait in `pipeline/data/setlists/<band>/pages/`, so a sync cut
short (by the budget, say) goes on from there next time; they are deleted once it finishes.
`--report` asks nothing and shows what the saved concerts hold and how their songs would join
the radio's.

An online `load` first asks the open music database (one request a second) for the studio
albums of each band whose albums were never fetched, were fetched for another id, or over a
month ago, by the id in its band file, and writes `pipeline/data/albums/<band>.json`, again our
own format: the band's id, when they were fetched, and the albums oldest first, each with its
id, title, release date and songs in order. The first such load takes about 40 seconds a band;
`--offline` uses the files as they are. An album is a release group of the album or EP type with
no second type (no live album, compilation, soundtrack or remix); its songs are first the
tracklist most of its official releases share in length, each track by the title most of them
give it, then every other song any of its releases has, oldest release first: bonus songs and
covers, and a song only remixed or played live there, by its title without the version. A remix,
live take or other title of a song already there ("Song for the Dead") isn't another song,
matched by its MusicBrainz recording, by title without a leading article, or by the songs of a
medley; nor is a song another album or EP has as its own (a live disc of old songs), also when a
live take there goes by the end of its title ("Millionaire"), nor a bonus film's. An EP whose
songs are all on a studio album or an earlier EP (a reissue, a remix EP) is left out. Each song
goes by its own title, not as a release may print it ("S***"). Albums saved by an older way of
picking are fetched again. A band whose fetch fails keeps its saved file, and the load says so;
after three failures in a row MusicBrainz counts as down, and the bands not yet asked wait for
the next load the same way.

`load` turns every band into a series of concerts (`series.kind` `live`, linked to its artist),
with venues, cities, tours, sets (`event_sets`) and songs in the order played (`event_songs`).
A song joins the recording the radio played when it is the same song: by artist and title, then
by title without the parts naming a version, then by the artist's MusicBrainz id; else it becomes
a song of its own. A cover is the song of the artist who wrote it, marked as a cover. Songs from
tape and songs nobody named are kept for the concert page but never counted. A concert gone from
its band's file is deleted, but a load deletes no more than 5% of a band's concerts unless given
`--accept-removals`, in case a sync went wrong. Concerts keep no address of any listing.

`load` also replaces each band's albums (`albums`, `album_songs`) with those in its albums file,
and finds which songs played at the band's concerts are each album song (`album_song_tracks`):
by title without the parts naming a version, however it was spelled, a cover's included, by the
setlist's title or the radio's; each song of a medley ("Stronger / Crazy") on either side; and a
part ("The Lord of Lightning, Pt. 1") also by the song played whole, never by another part. A hosted load takes the albums of the bands it
loads, those with concerts written by hand.

A load into a hosted database takes only the concerts written by hand, in
`<band>.local.json`, and leaves the synced ones out, since they may not be published. Never copy
synced concerts into that file: everything in it reaches the public site. To take a band's
concerts off the site, leave the file with an empty `concerts` list and load with
`--accept-removals`; deleting the file leaves them as loaded.

The site should connect as a login role that is a member of `audio_scraper_reader`, which can only
read:

```sql
create role site login password '…' in role audio_scraper_reader;
```

Visitors' marks of the concerts they went to (`concert_marks`) and their favorites (`favorites`)
are the only things the site writes, as a second login, a member of `audio_scraper_marker`, which
may add and remove them, read the events they name and the slugs a favorite names, and nothing
else. The read-only login can't read either table. A mark names its concert by source and id,
not by row, so a load that rebuilds a concert keeps its marks; a favorite names a song or artist
by its slug (kept through renames and never given to another; merged into one with a slug of its
own, it names nothing until the gone one returns), a show by its slug and an episode or concert
by its source and id. The pipeline never writes them.

### Layout

```
src/on_air/
├── domain/        models, shows, bands and their concerts, date and text rules; no I/O
├── sources/       Source protocol + registry; one per site, yt-dlp and local files
├── audio/         download (yt-dlp), ffmpeg, clip schedule
├── recognition/   Recognizer protocol, the services, local-first chain, clip cache, scanner
├── fingerprint/   landmark hashing and the local index of songs already identified
├── aggregation/   clip matches → plays
├── evaluation/    plays vs a reference tracklist
├── setlists/      the concert service: sync, request budget, matching concert songs to the radio's
├── services/      use cases: list episodes, analyze, backfill, index, compare, fetch song
│                  facts, refresh the site, report
├── catalog/       song facts and artist photos from outside services,
│                  credits, countries, and the cache on disk
├── db/            Postgres: migrations, upserts, loading runs and concerts, slugs, what changed
├── cli/           Typer commands
├── config.py      settings (AUDIO_SCRAPER_* variables, .env)
├── context.py     wires settings to services, recognizers and sources, with their pace
├── http.py        the shared HTTP client: timeout, user agent, retries
├── throttle.py    spaces out calls to one service, slowing down when refused
└── storage.py, runs.py, answers.py, params.py   run files on disk, analysis settings
```

New services plug in as a `Source` (see `sources/base.py`); new recognizers as a `Recognizer`.

### Checks

```sh
uv run ruff format . && uv run ruff check . && uv run ty check && uv run pytest
```

Database tests create and drop their own database on the local Postgres, and are skipped when it
is not running (in CI they fail instead). To use another server, set
`AUDIO_SCRAPER_TEST_DATABASE_URL` to a login that can create databases.

Git hooks (prek, installed with `uv run prek install`): before a
commit they only format and lint (ruff format, ruff check --fix, ty, Biome and tsc); before a
push they run `scripts/check.sh <part> --quick` for each part the pushed commits touch, and
Semgrep: everything but the site's sample data, build and browser tests, which CI runs before
any deploy. The tests, the
schema check, the build and the browser tests also run in CI and in `scripts/check.sh`, which
runs everything CI runs (`scripts/check.sh pipeline`, `site` or `semgrep` for one part).

Semgrep scans the code with its default rules (`scripts/semgrep.sh`, in
Docker) and fails on any finding; deploys wait for it. Tests are left out in `.semgrepignore`,
and the rules the script excludes say why. For a false positive in code, add the path there or
exclude the rule in the script, with the reason.

CI also runs both checks every Monday, so a dependency or runner change that breaks them shows
up in quiet weeks. Dependabot (`.github/dependabot.yml`) opens pull requests for security fixes
only, no routine version bumps; it needs **Dependabot security updates** turned on under the
repository's Settings → Advanced Security.

Outside services are paced, each by its own throttle (`throttle.py`): the recognition service
one call every 2 s (`AUDIO_SCRAPER_RECOGNIZER_INTERVAL_S`), shared through `pipeline/data/pace/`
by every command running at once, so a load beside a backfill keeps to it; the music store every
3 s; the radio-show site, the music database and the knowledge base every second; yt-dlp's walks
through an account's pages every second; the second recognition service every 0.6 s
(`AUDIO_SCRAPER_ACRCLOUD_INTERVAL_S`); and the concert service every 0.6 s
(`AUDIO_SCRAPER_SETLISTFM_INTERVAL_S`), shared the same way. A refusal doubles the wait, up to
60 s, and each answer eases it back toward the start; the music database instead keeps its pace
and retries when busy.
Requests through the shared client (`http.py`) are tried up to 5 times on timeouts, rate limits
and server errors, waiting as long as a `Retry-After` asks.

The backfill keeps an episode's audio when any of its clips failed, so it can be analysed
again without downloading, unless ffmpeg couldn't cut clips from the file: then it is deleted and
the next run downloads it again, and those clips count as failed, never as no song;
`--keep-audio` keeps all of it.

Settings can be overridden with `AUDIO_SCRAPER_*` environment variables or a `.env` file, e.g.
`AUDIO_SCRAPER_ANALYSIS__STEP_S=20`.

## Site

A Next.js app in `site/` that reads the database the pipeline loads; the one thing it writes is
visitors' marks of the concerts they went to.
Requires Node 26, as `.node-version` at the root says (CI reads it too).

```sh
cd site
pnpm install
pnpm dev                                  # http://localhost:3200
pnpm check                                # Biome, TypeScript, Vitest
```

Every script, run from `site/` as `pnpm <script>`:

| Script | What it does |
|---|---|
| `dev` | The site with live reload, on http://localhost:3200. |
| `build`, `start` | A production build, and serving it. |
| `check` | Biome, TypeScript and Vitest (unit and database tests); `lint`, `format`, `typecheck` and `test` run one of them. |
| `e2e` | Playwright, against a production build (see below). |
| `db:reader`, `db:reader:hosted` | Create the site's read-only login, locally or on the hosted database. |
| `db:marker`, `db:marker:hosted` | Create the site's login for concert marks and favorites, the only things it writes. |
| `db:fixtures` | Load the sample data into `audio_scraper_fixtures`, for builds and browser tests. |
| `db:pull`, `db:check` | Pull the schema from the migrations into `src/db/schema.ts`, or fail when it is stale. |

From the repository root, `scripts/check.sh` runs everything CI runs (`pipeline`, `site` or
`semgrep` for one part).

Besides a page for each show, episode, song and artist, the site has:

- `/`, an overview led by concerts: a search box, links to Concerts, Radio and the stats, how much the
  site holds, the newest concerts and the bands playing lately, then the radio's most aired
  songs and its latest episodes.
- For a band whose concerts are loaded, its artist page opens on an overview, as a show's
  does: its most played songs and latest concerts, each a page at a time with a link to all of
  them. The header stays while its tabs change: Overview, Concerts (`/artists/<slug>/concerts`:
  every concert, newest or oldest first, each opening in place to its setlist), Songs
  (`/artists/<slug>/songs`: every song it played live, sorted and paged like a show's songs,
  covers marked, each opening to the concerts it was played at) and, when the radio played it
  too, On the radio (`/artists/<slug>/radio`: each show it aired on, opening to its songs and
  their episodes). Highlights (`/artists/<slug>/highlights`) has the band's figures at a
  glance, concerts and new songs per year, the countries it played, its typical set (as many
  songs as the middle setlist holds, the most played, in their usual order), openers, closers,
  main set closers and encores, debuts, rarities, the songs back after the longest wait,
  covers, longest setlists, cities and the venues it returned to. The Concerts and Songs tabs, and Highlights below, keep to one tour when
  one is picked (`tour` in the address, kept through sorting, paging and the rows opened).
  The Songs tab also keeps to one of the band's albums it played from (`album`).
  The Concerts tab also keeps to concert dates (`from`, `to`), countries (`country`) and one
  town (`city`, picked beside the tour once the band played more than one). It leaves out the
  concerts whose setlist isn't known, unless none of those kept has one, and `setlist=all` (a tick
  box below the pickers, offered when some setlists are known but not all) brings them back,
  narrowing one
  cached list of the band's concerts rather than asking the database again. Its pickers and the
  setlist link share one pending address, so a second choice made while the first loads keeps
  both.
  Each concert has a page at `/artists/<slug>/live/<id>-<date>-<city>`, its
  songs by set and encore, tape songs and covers marked. Every song it played opens the
  song's own page at that band, `/songs/<song>?band=<slug>` (the old
  `/artists/<slug>/songs/<song>` redirects there): how often and over which years the band
  played it, at what share of its concerts with a known setlist, how many concerts it opened or
  closed and how often it was an encore, whose song a cover is, and the concerts it was played
  at, which keep to dates and countries too; a switch picks another band that played it.
  Concert data is a private copy of the concert service's setlists, which its terms allow only
  unpublished, so the band, concert, Concerts and concert stats pages ask search engines not to
  index them and none is in the sitemap; the home page and song pages, which also show
  concerts, are indexed.

- Signing in, with Google, once its keys are set (see `.env.example`; without them the site
  shows no sign-in at all). A signed-in visitor marks the concerts they went to ("I was there"
  on a concert page) and sees them on Mine, the visitor's own pages (`app/me/layout.tsx`, a
  404 while sign-in is off): `/me`, My concerts, one marked band at a time (`band` in
  the address, the most marked by default, so songs of different bands never mix): figures, the
  songs heard most and the debuts and rarities caught. A star on a song's, artist's, show's,
  episode's or concert's page, on a song's, artist's, band's, episode's or concert's row in a
  list, a setlist's songs included, or on a show's card on the Radio page (`/shows`) keeps it
  as a favorite; `/me/favorites`, the Favorites tab beside My concerts, lists them by kind, the
  most recently aired or played first, those with no date last, each with Remove.
  Both tabs end with a way to delete the account and every mark and favorite.
  `/privacy` says what is kept. Better Auth runs without a database (`src/account/`): the
  session is an encrypted cookie, and the visitor is known only by `PERSON_ID_SECRET`'s hash
  of their Google account's id, which must never change. Only the routes a Google sign-in
  needs are served. A second cookie, readable by the page, says someone is signed in, so a
  signed-out visit costs no request. The browser tests run with sign-in on, using the test
  keys in `e2e/sign-in.env`, and sign in by making the cookie themselves; none asks Google.

- A show's stats live on its page, in its Highlights tab, with two views: highlights
  (`/shows/<slug>/highlights`) and most played songs and artists
  (`/shows/<slug>/highlights/played`). Filters live in the address: `from` and `to` (air
  dates), `e` (picked episodes, repeated), `genre`, `rfrom` and `rto` (release years),
  `country` (repeated, with `except=1` to leave those out), and `artist` or `song`: most
  played keeps that artist's songs or that one song, highlights focus on it. Each filter clears
  on its own, from its field or from its chip above the results, and Clear all drops them all.
  A band's concert stats are laid out the same in its own Highlights tab
  (`/artists/<slug>/highlights` and `.../played`): its tour, dates and countries in one panel,
  chips of the filters in use and the concerts counted, then highlights or most played songs.
- `/stats`, Stats in the menu, only picks a show (Radio shows) or a band (Concerts, `/stats/live`,
  by name in a field that narrows as it is typed in) and opens its stats. The proxy sends the
  old addresses that named one (`/stats?show=`, `/stats/played?show=`, `/stats/live?band=`,
  `/stats/live/played?band=`) to its tab with a 308, the other filters kept.
- `/incomplete`: episodes with clips that could not be checked, and where those clips start.
- `/live`, Concerts in the menu (Home, Concerts, Stats, Radio, Incomplete): every band whose concerts are loaded, with its photo, paged on its own
  (`bandpage`, `bandsize`; each list's links keep the other's place), then every concert of
  them all in one paged table, newest or oldest first, kept to one band by a picker once there are
  several (`?band=`), to dates and countries, and, as a band's Concerts tab, to those with a known
  setlist unless `setlist=all`; each concert names its band and opens to its setlist. A signed-in
  visitor can keep it, a band's concerts and a band song's concerts to the ones they marked
  (`went=1`): the lists stay cached for everyone, and only the table, already drawn per
  request, reads the visitor's marks.
- `/search?q=`: songs and artists by name, folded as described below, with the same country
  filter. While concerts are loaded it offers to search them instead (`in=live`): songs as
  each band played them, and bands by name.

A song page shows how the bands played it live, then its radio airings and other versions;
an artist page lists the artist's songs other bands played, each opening the song at that
band. A song bands played but the radio never aired has a song page too, left out of the
sitemap.

`src/` is arranged by feature, each folder holding its own components, queries and helpers:

- `artist/`, `song/`, `episode/`, `show/`: the pages of each, with their queries.
- `live/`: a band's concerts and songs played, and the concert pages.
- `stats/`: the stats page, its filters, most played lists and highlights.
- `search/`: the search box, its queries and the name folding it shares with the pipeline.
- `drill/`: rows that open in place; `countries/`: the country filter.
- `list/`, `artwork/`, `loading/`, `layout/`, `shared/`: what several features use.
- `routes/`: the addresses of pages built ahead; `seo/`: metadata, structured data, sitemaps.
- `i18n/`: next-intl setup and number and date formats.
- `db/`: the connection, the pulled schema, plain SQL helpers and the cache tied to `load`.
- `testing/`: the test database and sample data the database tests use.
- `app/`: only the routes, which stay thin.

Tests sit beside the code they test; those that need the test database are named
`*.db.test.ts`.

The site reads as its own login, a member of `audio_scraper_reader`. Copy `.env.example` to
`.env.local` and choose a password; for a server other than the local one, also copy
`.env.admin.example` to `.env.admin` (only the `db:*` scripts and the tests read it, never the
site). Then create the logins once with `pnpm db:reader` and `pnpm db:marker`.

`src/db/schema.ts` is pulled from the database, never edited: the pipeline's SQL migrations stay
the only definition. After changing a migration, `pnpm db:pull` loads the sample runs (`fixtures/`)
into a scratch database through the pipeline's own `load` and pulls the schema from it;
`pnpm db:check` fails when the committed copy differs. Tests load the same sample data into a
database and login of their own; `pnpm db:fixtures` keeps one, `audio_scraper_fixtures`, for
builds and end-to-end tests:

```sh
set -a; source e2e/sign-in.env; set +a    # the browser tests' sign-in keys, test values
pnpm db:fixtures
export DATABASE_URL=postgres://audio_scraper_site:<password>@localhost:5440/audio_scraper_fixtures
pnpm build && pnpm e2e                    # Playwright, against the production build
```

`pnpm db:fixtures` gives the site's login the password from `.env.local`, while
`scripts/check.sh` builds and runs the browser tests with `FIXTURES_DATABASE_URL`, which
defaults to the password `audio_scraper_site`. If you chose another password, export
`FIXTURES_DATABASE_URL` with it before running `scripts/check.sh`.

Statistics count airings (see above), so a song heard twice back to back counts once. Episodes
still waiting for analysis, or with clips that failed, are shown as such and counted as far as
they go. Every show's pages are built ahead, and of the episode, song and artist pages the five
newest episodes and five most aired songs and artists (`src/routes/params.ts`); the rest render
on their first visit. Stats and search depend on the address's query, so they render on request
from cached queries. Every query's result stays cached until `load` refreshes the
site (search results only for minutes): give the site a `REFRESH_TOKEN` and the pipeline the
same value in `AUDIO_SCRAPER_SITE_REFRESH_TOKEN`, with the site's address in
`AUDIO_SCRAPER_SITE_URL`. `load` sends the token only over https or to localhost, and refuses
an address with a user name or password in it. A load that cannot reach the site says so and
exits with an error; run it again once the site is reachable (`--offline` makes that quick),
since pages otherwise keep their old data for up to 30 days. They keep it that long on
purpose: on Vercel every render of a page is a billed ISR write, so a page is only rendered
again after a load.
Queries are plain SQL, so the pulled schema does not type them:
the database tests, one or more per query, are what catch a query a migration breaks.

Some lists load only when opened, from routes under `/api/` that answer with ready-made rows
the browser keeps for a minute: a drill-down row's contents from `/api/children/<kind>/<id>`
(`src/drill/`), and a highlights popover's songs or episodes from `/api/highlights/<panel>`
(the code calls a popover a panel: `src/stats/panel-*`, `panels.ts`). A popover's address is
its page's stats query plus parameters of its own (`id`, `start`, `rec`, `with`) naming what it
lists. The route counts through the same `loadScope`, `loadStats` and `highlightsInput` as the
page, so a filter applied there reaches the popovers too, and it refuses an artist or song the
page doesn't count. A new kind of popover is a case of `PanelSubject`, with its parameters in
`panel-request.ts` and its rows in `panels.ts`; a new filter must not take one of the popovers'
parameter names, which `panel-request.test.ts` checks. A band's highlights open popovers the same
way from `/api/band-highlights/<panel>` (`src/live/band-panel-request.ts`, `band-panels.ts`):
a year's concerts, the songs first played in a year, the concerts in a country, city or venue,
or those where a song opened, closed or came in the encore, counted through the same
`loadBandStats` as the page.

Search folds what is typed exactly as the pipeline folds names (`name_key`), so "balasevic"
finds "Đorđe Balašević". JavaScript has no `casefold` and other word characters, so
`src/search/unicode.generated.ts` holds the pipeline's own answers; after a Python upgrade, rerun
`uv run --project ../pipeline python scripts/unicode-tables.py`. Both sides test the same cases
in `pipeline/tests/fixtures/fold_cases.json`.

Pages describe themselves for search engines and for links shared in chat and social apps:
a title, a description built from their stats, a preview picture, and on artist and song pages
schema.org structured data. Song, artist, episode, show and stats pages draw their own preview
(an `opengraph-image` route beside the page, `src/seo/preview-image.tsx`): the kind of page, its
title, a few figures and its artwork, shown as a large card; other pages use the cover or photo,
or the site's own picture (`/share-image`). The artwork is fetched only when `SITE_URL` is set,
so test and local builds draw without it. `robots.txt` keeps crawlers out of `/search` and
`/api/`. The sitemap is split by kind (pages, episodes, songs, artists) and by 50,000
addresses, as `/sitemap/<kind>-<n>.xml` (`src/seo/sitemaps.ts`), and `robots.txt` lists each
part. Canonical links, full addresses in the cards and the sitemaps need the site's public
address in `SITE_URL`; without it they are left out, the sitemaps are empty and `robots.txt`
lists none.

All interface text lives in `messages/en.json` as ICU messages read through next-intl; adding a
language means adding a file with the same keys and choosing the locale in `src/i18n/request.ts`.
The theme is a dark, colorful one unless the visitor picks the system's, light or dark: a click
on the header's theme button moves to the next, which the button shows, and its arrow lists them
all.


## Hosting

The site runs on Vercel's free Hobby plan (personal, non-commercial use) and reads a free Neon
Postgres; the pipeline stays on your own computer and loads into Neon. Pages stay cached until a
load refreshes them, so most visits never reach the database, and Neon's compute sleeps when
idle; the first uncached request after a sleep (a search, say) waits about half a second for it.

Use Neon's **direct** address everywhere, the one without `-pooler` in its host: `load` holds a
database lock for its whole session, and the site sets a read-only, time-limited session as it
connects, neither of which survives the pooled address.

1. **Neon:** create a project in Frankfurt (AWS `eu-central-1`, next to the site's `fra1` in
   `site/vercel.json`) and copy the owner's direct address.
2. **Load:** copy `pipeline/.env.hosted.example` to `pipeline/.env.hosted`. Put the owner's
   address in `AUDIO_SCRAPER_ADMIN_DATABASE_URL`, and in `AUDIO_SCRAPER_DATABASE_URL` the same
   address with the pipeline's own login, `audio_scraper_pipeline`, and a long random
   password of your choosing. From `pipeline/`, run
   `uv run --env-file .env.hosted on-air pipeline-login` once: it migrates the database
   as the owner, then makes that login and hands it every table, view and function, so
   loading and migrating never need the owner, who can also manage roles and databases. Run
   it again to change the password. Then remove the admin address from the file, and
   `uv run --env-file .env.hosted on-air load` loads everything; plain `load` keeps
   going to the local one.
3. **The site's logins:** copy `site/.env.hosted.example` to `site/.env.hosted`, choose a long
   password for each of the site's two logins, and run `pnpm db:reader:hosted` and
   `pnpm db:marker:hosted` from `site/`. The marks login's group must exist before the deploy
   migrates the database to the marks table, since the pipeline's login can't make roles.
4. **Vercel:** import the repository with `site` as its root directory and these environment
   variables: `DATABASE_URL` (the site's login from step 3), `SITE_URL` (its public address),
   `REFRESH_TOKEN` (the value in `pipeline/.env.hosted`). The build reads the database, so it
   needs them too. For sign-in, also `MARKS_DATABASE_URL` (the marks login from step 3),
   `BETTER_AUTH_SECRET` and `PERSON_ID_SECRET` (two long random values; never change the
   second, or every mark loses its visitor) and `GOOGLE_CLIENT_ID` and
   `GOOGLE_CLIENT_SECRET`, from an OAuth client of type Web application in the Google Cloud
   console (APIs & Services → Credentials), with `<SITE_URL>/api/auth/callback/google` as its
   redirect address and the consent screen published (its home page `<SITE_URL>`, privacy
   policy `<SITE_URL>/privacy`, and the site's domain as an authorized domain), and
   `PRIVACY_CONTACT_URL`, where `/privacy` sends questions (the GitHub project's issues
   page). `/privacy` is served even before sign-in is on. Leave any of the sign-in keys out and the site
   offers no sign-in. Sign-in posts to `/api/auth/`, under the rate limit of step 8. `site/vercel.json` installs and builds through a pinned corepack run with
   npx (Node 26 no longer bundles it), which uses the pnpm that `package.json` names; Vercel's
   own detection fell back to an old pnpm that can't read the lockfile.
5. **Refreshing:** set `AUDIO_SCRAPER_SITE_URL` in `pipeline/.env.hosted` to the site's address;
   from then on each hosted load refreshes the site. A refresh makes every page render again
   on its next visit, and each render whose page changed is a billed ISR write, so during a
   backfill load the hosted database in batches (say once a day), not after every episode.
6. **Deploys:** `.github/workflows/deploy.yml` checks each push to `main` (pipeline, site,
   Semgrep) and deploys it once they pass, if the push changes what the site is built from
   (`site/`, `.node-version` or the migrations; `scripts/deploy-is-current.sh`). A push of
   docs or pipeline code alone leaves the live site as it is, since every deployment starts
   Vercel's page cache empty and refilling it is billed; a push of only `docs/` and Markdown
   files doesn't run the workflow at all. Vercel's own Git deploys are off
   (`site/vercel.json`). If the newest commit changing the site fails its checks, nothing
   deploys until a later push changing the site passes: an older commit that passed doesn't
   go live in its place. In GitHub, add an environment
   `production` (Settings → Environments) limited to the `main` branch, and give it three
   secrets with `gh secret set <name> --env production`, which asks for the value:
   `VERCEL_TOKEN` (Vercel → Account Settings → Tokens, scoped to the team that owns the
   project, with an expiry), `VERCEL_ORG_ID` (the team's Settings → General → Team ID)
   and `VERCEL_PROJECT_ID` (the project's Settings → General → Project ID). Do this
   before the first push that carries the workflow: otherwise GitHub creates the
   environment itself, with no branch limit, and the deploy fails for want of secrets.
   Set the project's Node.js Version (Settings → Build and Deployment) to 26.x, as
   `engines` says.
   Before each build, a job of its own runs `on-air migrate` against Neon, so a
   push that needs a new table or column doesn't wait for your next load. Give it the
   pipeline's login from step 2 as a fourth secret, `MIGRATE_DATABASE_URL`: the
   `AUDIO_SCRAPER_DATABASE_URL` in `pipeline/.env.hosted`, as it is; without
   it the step is skipped with a warning. If a load holds the database for more than five
   minutes, the deploy fails and says so; re-run it once the load is done. The site still
   live meets the new schema before its own new code does, so a migration must keep the
   code before it working: add, then drop what's no longer read in a later push. A column
   that `load` fills is empty until the next hosted load, so push the site code that reads
   it only after that load. A migration stays applied even if its build fails, and there
   are no down-migrations: roll back only to a deployment that reads the current schema,
   and past a dropped column fix forward instead.
7. **Page check:** `gh workflow run pages` opens every page in the sitemaps
   (`site/scripts/check-pages.ts`) and fails if any errors, including those that fail after
   their 200 status has streamed. Only a sample of pages is built ahead, so this is where a
   page broken by odd real data shows up. It runs only by hand, not after each deploy: it
   renders every page, and each render on a new deployment is a billed ISR write, so run it
   after a change that could break pages on real data. Set the site's address as a
   repository variable with `gh variable set SITE_URL`; without it the check is skipped with
   a warning. To check from your own computer: `node site/scripts/check-pages.ts https://<site>`.
8. **Rate limit:** the lists that open in place (`/api/children`, `/api/highlights`,
   `/api/band-highlights`) answer
   any address, so a script trying many could keep the database busy. In Vercel, the
   project's **Firewall → Configure → New Rule**: if **Request Path** starts with `/api/`,
   or (a second condition, joined by OR) **Request Header** `next-action` exists, which
   catches the server actions that mark concerts on the pages themselves, then **Rate Limit**, fixed window, 60 seconds, 120 requests, keyed by IP, answering
   **Too Many Requests**; then **Publish**. Someone clicking can't come near that. Hobby
   includes one such rule and a million allowed requests a month.

**Redeploying and rolling back.** To deploy again, re-run the failed run in Actions, or
run `gh workflow run deploy` to check and deploy the tip of `main`. Don't run
`vercel deploy` from your own computer: it skips the checks. A failed build leaves the
last good deployment live. To roll back, use **Instant Rollback** on the project's
production deployment (Hobby goes back one deployment). It holds until the next deploy:
the workflow puts each build live with `vercel promote`, which also ends a rollback.
When the token expires, the deploy fails; create a new one and set `VERCEL_TOKEN` again.

## Licence

The code is under the MIT licence (`LICENSE`). It covers the code only, not the songs,
artwork, tracklists or setlists that come from outside services.
