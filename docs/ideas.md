# Ideas for later

Work I'd like to do some day, not yet planned. Newest at the top. When one is picked up, it
moves to a plan in `docs/tasks/` and is crossed off here.

## Sample data that matches its builder — 2026-12-27

Running `site/fixtures/build.py` rewrites about 30 committed sample files. Most lose only
their final newline, which Biome adds back on commit, but some really differ: an album's
`kind` goes from `ep` to `album`, its `songs` change, and runs gain `picked_by`. So the
committed sample data is no longer what the builder makes, and the next run of it brings
unrelated changes. Bring the builder and the files back in step (decide which side is right
for each difference), make the builder end files with a newline, and add a check, such as
building into a scratch folder in `scripts/check.sh`, that fails when they drift apart.

## ~~Song pictures by the closest release — 2026-12-27~~ Done 2026-12-27 (the single's, else the album's or EP's cover from the Cover Art Archive; an online load fetches them)

- A song shows the first picture it has, in this order: the song's own image, its single's
  cover, its album's cover, then its band's or artist's photo.
- Today a song shows its recording's cover (`cover_url`, Apple's artwork for the track, often
  from a compilation or an album) or else its first artist's photo (`SONG_COVER` in
  `site/src/db/sql.ts`). There is no separate single cover: the pipeline would need to find the
  song's single (MusicBrainz release groups of type single, or Apple's single release) and keep
  its cover beside the album's.

## ~~A colorful theme beside light and dark — 2026-12-26~~ Done 2026-12-26

- A third theme: many colors that fit together, vibrant, happy and rainbow-like, while
  text stays readable (contrast checked like the other two).
- Picked from the same theme switch as light and dark; charts, swatches and badges take
  their colors from it too.

## ~~Album coverage on Mine — 2026-12-26~~ Done 2026-12-26 (an online load fetches them)

- Per album of a band, how many of its songs you heard live, as a percentage. The database
  has almost no albums for live songs (2 to 9 of about 100 per band have one), so this waits
  for the pipeline to look up each recording's release (MusicBrainz release groups for the
  band's studio albums) and load it. Mine already shows the share of the band's live songs
  you heard.

## ~~Your concerts by year — 2026-12-25~~ (done 2026-12-26: "All your concerts by year" on Mine)

- On Mine, the concerts you went to grouped by year, newest year first, with how many each
  year had: a look back at your concert-going over time, beside the stats it already shows.
  Mine is personal and noindex, so this stays off the public pages.

## ~~Check how reusable the components are, and how DRY the code is — 2026-12-25~~ Done 2026-12-26 (the reuse review and its fixes)

- A pass over the whole site (and the pipeline) for components and logic written twice
  that one shared piece would serve, and shared pieces that grew special cases instead.
  Starting points already seen: the near-twin load-error components of concert marks and
  favorites (`marks/marks-load-error*`, `favorites/favorites-load-error*`), page stars and
  row stars built in two shapes (merged in the favorites cleanup: both take one named
  favorite), and row builders in `list/rows.ts` and `live/*helpers.ts` that each assemble
  similar rows.
- Do it as a read-only review first (the /simplify lenses: reuse, simplification,
  efficiency, altitude), then pick what is worth changing; merging what only looks alike
  adds indirection, so each merge should name a concept.

## ~~Shorter GitHub Actions runs — 2026-12-25~~ Done 2026-12-26 (notes-only pushes skip the run, e2e runs in its own job, Playwright's browser is cached; 4 browser-test workers were tried and reverted, no faster on CI's 4 cores and flakier)

A push to main takes about 4 to 4.5 minutes to deploy: the checks run in parallel and
`site / check` is the long one (about 2:50), then `newest`, `migrate` and `deploy` (the Vercel
build, about 1:15) one after another. In `site / check`, about 20 s is setup, then unit tests
17 s, build 20 s, Playwright install 18 s and e2e 74 s, all in a row. Ways to cut it, the
biggest first:

- **Skip the run for pushes that change no code.** A push touching only `docs/`, `*.md` or
  `.claude/` still runs all checks (3 minutes) and then deploys nothing
  (`deploy-is-current.sh --changed`). A `paths-ignore` on `deploy.yml`'s push trigger
  would skip it outright. Today about half the pushes were notes.
- **Run e2e in its own job**, beside unit tests and type checks instead of after them: the
  long path becomes setup, fixtures, build, browser install and e2e (about 2:15).
- **Cache Playwright's browser** (`actions/cache` on `~/.cache/ms-playwright`, keyed on its
  version): most of the 18 s install. A new action, so ask first.
- **More Playwright workers in CI** (the runner has 4 cores, Playwright uses half): maybe
  20-30 s off e2e, at the risk of more timing flakes against one `next start`.

Not worth it: reusing CI's build for the deploy (CI builds against the test data, the deploy
against the hosted database), and speeding up `pipeline / check`, which isn't the long path.

## Follow a favorite — 2026-12-24

- ~~Keep favorites: songs, artists, bands, shows or episodes, starred from their pages and
  lists, and listed on Mine beside My concerts~~ — done 2026-12-24.
- Follow a favorite, hearing of a new episode of a show or a new concert of a band. It
  needs a way to tell the visitor (an email, a feed, a notice on their next visit) that the
  site doesn't have, and an email would be personal data the stateless sign-in keeps out.
- **On hold (2026-12-25):** wait until favorites see real use; the site serves a handful of
  people and the notice would cost a write per visit and a header that differs per visitor.
  ~~A cheaper first step, if wanted: sort Favorites by latest activity and show each row's last
  date ("last aired Dec 19"), so what's new rises to the top with nothing new stored.~~ —
  done 2026-12-25.
- How it could tell the visitor without keeping anything about them but what it keeps now
  (2026-12-25):
  - **A notice on their next visit, first.** Each favorite row gets a `seen_at` time,
    written by the marks login like the rest of the row and deleted with it. Favorites shows
    "2 new episodes" or "1 new concert" on a starred show or band, counting what `load` added
    after `seen_at`, and the header's Mine link gets a dot when anything is new. Opening the
    favorite, or Favorites, sets `seen_at` to now. Nothing leaves the site, no contact
    details are stored, and the read stays per visitor and uncached, as favorites are now.
  - **Public feeds for shows, next.** An Atom feed per show (`/shows/<slug>/feed.xml`) of
    its analysed episodes and their songs, with a "Follow in a feed reader" link on the show
    page and beside a starred show. The visitor's reader does the following, so the site
    learns nothing about who follows. Bands get no feed: the concert service's terms allow its
    setlists only unpublished, so concert pages stay out of search engines and out of feeds.
  - **Not web push or email.** Both store something personal (an address, or a push
    endpoint at a browser maker's service) and need a sender that reads every visitor's
    favorites, which no login may do: the pipeline can't read them and the site reads only
    the signed-in visitor's own.

## ~~Sign in and mark the concerts you went to~~ — done 2026-12-24

- Visitors sign in (Google first) and mark concerts they went to; the live stats then also
  work over "my concerts": songs heard most, debuts and rarities caught, cities, and so on.
- It changes three ground rules, so it needs its own plan first:
  - The site only reads today, as a login that can't write. Saving marks needs a writer:
    a separate table and login for user data only, or a small service, so the read-only
    guarantee still holds for everything else.
  - Synced concerts are local only (setlist.fm's terms; see the series and events plan). Showing
    them publicly first needs the switch to a short cache with their required links.
  - Accounts are personal data: a privacy notice, deleting an account and its marks, and as
    little kept as possible (an id and the marks, no profile).
- Ask before adding the auth library (Auth.js or similar).
- Done: Google sign-in through Better Auth with no database, marks in `concert_marks`
  written by a login of their own, `/me` with the visitor's stats, `/privacy`, and deleting
  an account. Only the concerts on the public site (those written by hand) can be marked;
  making synced concerts public is still its own project.

## ~~A home button in the header~~ — done 2026-12-24

- The top left is a plain text link home; make it a proper home button (an icon, or the
  site's mark with the name), easy to hit on a phone.
- Done: the site's mark (level-meter bars, as on the share picture) beside the name, as one
  link with a phone-sized hit area.

## ~~Open the stats on Highlights~~ — done 2026-12-24

- The stats page opens on Most played (`STATS_PATHS.played` is `/stats`,
  `site/src/stats/stats-query.ts`); open it on Highlights instead, with Most played as the
  second tab. Every link built by `statsHref` and the nav link follow the default.
- Done: highlights at `/stats`, most played at `/stats/played`; `/stats/highlights` redirects.

## ~~A favicon of our own~~ — done 2026-12-24

- `site/src/app/favicon.ico` is still the starter icon; make one for on-air, plus an
  `icon` and `apple-icon` in the app folder, in light and dark.
- Done: `icon.svg` (dark tile on light systems, light on dark), a generated `apple-icon`, and
  `favicon.ico` redrawn with the mark for browsers without SVG icons.

## ~~Link previews (WhatsApp, Slack, social)~~ — done 2026-12-24

- Shared links show a small card at best: `seo/metadata.ts` sets Open Graph and a
  `summary` Twitter card, with an image only when the page has artwork.
- Make `opengraph-image` routes that draw a preview for every page (show, episode, song,
  artist, stats): title, a figure or two, the artwork when there is one, the site's look.
  Then a `summary_large_image` card. Check how WhatsApp and Slack crop and cache them.
- Done: `opengraph-image` routes for song, artist (and band), episode, show and stats pages,
  with `summary_large_image` cards. Not yet checked in WhatsApp and Slack themselves.

## ~~Artists sharing one name~~ — done 2026-12-24

- Two artists with the same name (several bands are called Jungle) could have their songs
  mixed on one page: namesakes merge by folded name when nothing tells them apart
  (`pipeline/src/on_air/db/namesakes.py`).
- Checked 2026-12-23 on the dev data: Jungle's 16 songs are all the UK duo's, so nothing is
  mixed today. Worth a guard anyway: keep namesakes apart when their MusicBrainz ids
  differ, and list same-named artists for a look. Related: the series and events plan merges
  artists that share one MusicBrainz id (`docs/tasks/series-events.md`), the opposite case.
- Done: the guard was already there (`musicbrainz_tells_apart` in `namesakes.py`, tested in
  `test_namesakes_become_one_artist_unless_musicbrainz_tells_them_apart`); `on-air namesakes`
  now lists the artists kept apart under one name, with their addresses and ids.

## ~~A wider MusicBrainz search for songs it knows no ISRC of~~ — done 2026-12-19

- A song MusicBrainz doesn't know by ISRC is searched by artist and title, 25 recordings at a
  time, and for well-known songs the studio original is often not among them: Queen's "Don't
  Stop Me Now" finds live takes and a 1984 compilation, Blur's "Song 2" a 2004 one.
- Ask for 100 (MusicBrainz's most), or leave live takes out of the query, then ask the 800
  or so saved searches again once, as ISRCs were asked again for their releases.
- Then a "released abroad first" card on the stats highlights could be tried again: songs
  first released in a state that is none of their own, the most aired first.
- Done: searches ask for 100, and the 105 saved ones that came back full at 25 are asked
  again on the next load. Tried live: "Don't Stop Me Now" now gets 1978, "Song 2" 1997.

## ~~First releases from the original recording, not a reissue~~ — done 2026-12-19

- A song is often matched to a reissue's or compilation's recording, so its first release
  is that one's: Bowie's "Changes" showed 1994 and Italy, R.E.M.'s "Radio Free Europe" 1990
  and Italy. Five of the top eight in a "released abroad first" card were like that, so the
  card was left out of the stats highlights.
- Done: a scan year before MusicBrainz's first release wins and places the song nowhere,
  and searches skip live takes, DJ mixes and videos and prefer, within a year, the
  recording on the most releases. On the dev data 172 songs change year (Sade's "Your Love
  Is King" 1987 → 1984, Idoli's "Kenozoik" 1997 → 1982) and 83 their first-release state.

## ~~Countries from Wikidata for artists MusicBrainz places nowhere~~ — done 2026-12-19

- About 28 artists MusicBrainz knows (it has their id) have no area there, so they get no
  country; `artists.toml`'s `[country]` table is the hand-kept fallback for now.
- Wikidata often has their country (P27 for people, P495 or P17 for bands), and the pipeline
  already reads Wikidata ids from MusicBrainz and talks to Wikimedia for photos: no new
  service, free. Ask once per artist through the shared HTTP client and throttle, cache the
  answer like the other catalog answers, and use it only when MusicBrainz names no area.
- Keep the rule that a wrong country is worse than none: take it only when Wikidata gives
  one state today (a former one like Yugoslavia goes through the same release-date rule as
  now), and let `[country]` in `artists.toml` still win.
- `no-country` should then list only what's left after both.
- Done: its own country (P495, P27, P17) when that is one state today, else the state of
  where it began (P740 where a group formed, P19 where a person was born), as MusicBrainz's
  begin area is read. Of 43 artists MusicBrainz knows but placed nowhere, 7 had a Wikidata
  item, and 5 of those got a state.

## ~~Set the filters apart from the content~~ — done 2026-12-18

- Filters and results share one look, so it's hard to see what's going on on a page. Options:
  the filters in a tinted, bordered panel; a toolbar band under the header (pinned on
  desktop); a sidebar with a slide-up sheet on phones; the page tinted with results in white
  cards; removable chips above the results naming each filter applied. Leaning towards the
  panel plus the chips.
- Done as the panel plus the chips, on `/stats`, with the artist and song fields moved into
  the panel.

## ~~Check every page after a deploy~~ — done 2026-12-18

- The build renders only a sample of the detail pages, so one that breaks on odd real data
  fails for its first visitor instead of failing the build. After each deploy, open every
  address in the sitemap once and report any that error.
- Done as the `pages` job of the deploy workflow; pages that fail after streaming their 200
  status count too. Since 2026-12-19 it runs only by hand (`gh workflow run pages`): every
  page it opens on a new deployment is a billed ISR write on Vercel.

## ~~Interesting general stats~~ — done 2026-12-16

- Highlights at the top of `/stats`, following its show, date, episode and country filters:
  totals and songs aired once, favourites (many plays from few songs), deepest catalogues,
  airings by decade with the typical release year and oldest songs, evergreens (longest
  stretch between first and last airing), songs played together, and shares by country,
  genre and label. Then (2026-12-19): openers and closers, newcomers per month, streaks
  across consecutive episodes, and the typical age of what aired each year.
- They became their own tab, `/stats/highlights`, next to most played.

## ~~Site folders by feature, not by kind~~ — done 2026-12-16

- Arrange `site/src` by what it is about (artist, song, episode, show, stats, search, and
  later auth) instead of by kind of file (`components/`, `db/queries/`, `lib/`). Each
  feature folder holds its own components, queries and helpers; only shared pieces stay in
  a common folder. Next's `app/` stays for routes, kept thin, importing from the features.

## ~~No play count on episodes listed under a song~~ — done 2026-12-16

- Episodes listed for a song show how often it played only when more than once.

## ~~Simpler "incomplete" note, and a page of unchecked audio~~ — done 2026-12-16

- Episodes just say they're possibly incomplete. Each run now records where every clip that
  couldn't be checked starts (`run.json` → `analysis_runs.failed_at`), and the public page
  `/incomplete` lists those episodes with the positions, linking to each episode and its
  Mixcloud page. Runs recorded before this show only how many clips failed (none of today's
  real runs had any).

## ~~Indent opened rows more~~ — done 2026-12-16

- The guide line moved from 16px to 24px in, and opened rows start 32px after it.

## ~~Say what `load` added~~ — done 2026-12-16

- `load` compares the database before and after, inside its transaction, and lists new shows,
  newly listed and newly analysed episodes, and episodes analysed again whose songs changed;
  10 per section, `--all` for everything.

## ~~Page through the show overview's lists~~ — done 2026-12-16

- Most played songs and artists and the latest episodes each page on in place, 10 per
  page, each list's page in the address (`songs=2&artists=3&episodes=2`); paging doesn't
  scroll the page, and the links to the full tabs stay.

## ~~Filter songs and artists by country of origin~~ — done 2026-12-16

- Song pages show the song's countries and first release year, artist pages the artist's
  country. A show's full song and artist tables and `/stats` filter by country: tick
  several, then keep only those or all but those (`country` repeated, `except=1` in the
  address). Songs match on their countries, former states included; artists on their own. Rows
  with no known country are left out by "only" and kept by "all but".
- Filter the song and artist lists (and stats) by the artist's country, e.g. only
  ex-Yugoslav music, or everything but the UK and US.
- Nothing stored has a country yet (2026-12-15): artists would need one from an outside
  source, e.g. MusicBrainz (free; an artist's "area" and "country"), matched by name or
  through the song's ISRC.
- Decided (2026-12-15): a song can have several countries, e.g. one per credited artist from
  different countries. Artists get today's state (e.g. Croatia, Serbia). A song also gets
  the former country (Yugoslavia, Czechoslovakia) only if it was first released while that
  country existed: an EKV song from 1986 is Serbia and Yugoslavia, a song by a modern
  Croatian band like IDEM is only Croatia. So the former country belongs to the song,
  worked out from its artists' states and its release date.
- Release dates: 442 of 458 stored songs have one (2026-12-15), but it's the date of the
  release Shazam matched, often a later compilation or reissue (an EKV song shows 2006).
  Store each song's original (first) release date as well, e.g. MusicBrainz's
  "first-release-date" for a recording, found through its ISRC.
- Decided (2026-12-15): store MusicBrainz data only for our own artists and songs, not a
  copy of all of MusicBrainz. Fetch it from the MusicBrainz API (about one request a
  second: roughly 15 minutes for today's ~370 artists and ~460 songs, then seconds per new
  episode), and keep the full records it returns (artist area and life span, recording
  first-release-date, ISRCs) so new uses can be worked out later without asking again.
  Our database is 11 MB today, so this adds little. Core MusicBrainz data is CC0; some
  extras like tags and ratings are non-commercial. A full local copy (their Postgres dumps,
  tens of GB) only if we ever need data beyond our own songs.
- Not done: country of the artist vs. where the recording was released; artists with no
  match.

## ~~Stats for a date range, or for picked episodes~~ — done 2026-12-16

- One page, `/stats`, linked from the home page and each show: pick a show (or all shows,
  guest mixes included) and an air date range, then optionally tick episodes in that range
  to count only those. Everything is in the address (`show`, `from`, `to`, `e` per picked
  episode), so a view can be shared; picked episodes can span shows. Most played songs and
  artists page 10 at a time, as on the show overview.
- The show's own songs and artists tabs take the same `from` and `to` (done 2026-12-19):
  sorting, letters, pages, countries and rows opened in place keep the range.

## Spotify playlists for episodes — 2026-12-15

- **Planned, on hold (2026-12-27):** a full plan, reviewed five times, is in
  `docs/tasks/spotify-playlists.md` (kept locally, not in git): public playlists for episodes
  and concerts made by the hosted load in a dedicated Spotify account, an "Open in Spotify"
  link, and "Save to my Spotify" on every song list for up to five invited accounts, in seven
  commits. Its decision forks are listed at the end, not yet put to the user. Nothing is built.
- **On hold (2026-12-17):** wait until the site is released and people ask for it. A first
  version (song links plus a playlist per episode) is on the `spotify` branch, built on
  `main` as of 2026-12-16; it needs rebasing onto the reviewed pipeline and site first, and
  has never run against the real Spotify.
- Make a Spotify playlist of each episode's songs, in the order they were played, and link it
  from the episode page.
- Matching songs to Spotify: most stored songs already have an ISRC (319 of 334 on
  2026-12-15), which Spotify search takes as `isrc:<code>`; fall back to artist and title
  for the rest, and leave out what doesn't match rather than guess.
- To settle: whose account owns the playlists, and whether playlists are made when an
  episode is loaded or on demand; Spotify's API terms and limits for creating many
  playlists; keeping a playlist up to date when an episode is re-analysed.
- Maybe also a playlist per show (most played, or everything).
- 2026-12-23: or let a signed-in visitor save any list (an episode, a concert, a show's or
  their own most played) as a playlist in their own Spotify account, with Spotify's own
  sign-in and only the playlist scope; no shared account owning many playlists. Spotify's
  development mode allows only a few named users until it approves an extended quota.
- 2026-12-23: also playlists from a band's setlists (one concert, a tour's typical set, or
  the most played live), once the setlists work lands. They'd be built from our own matched
  songs, not by copying setlist.fm.

## ~~Hosting, database and deployment~~ — done 2026-12-19

- Put the site online: Vercel for the site, a hosted Postgres (e.g. Neon) for the data.
- How the database gets there: whether the pipeline writes straight to the hosted database or
  a local one is copied up after each load, and how the site's refresh is triggered then.
- Deployment: build and deploy from `main`, with the site's read-only login and the admin
  login kept apart, and no secrets in the repository.
- Going remote (GitHub), fitted to working solo on `main` without PRs:
  - A pre-push hook that runs `scripts/check.sh pipeline` and/or `site`, depending on which
    parts the pushed commits touch: with no PRs, it's the last stop before `main`.
  - Dependabot for security fixes only (routine version bumps off): one config file.
  - CI: cancel a run when a newer push supersedes it; a weekly scheduled run so dependency
    breakage shows up in quiet weeks.
  - Semgrep in CI, failing on any finding, with an ignore file for false positives; worth it
    once the site is public (the refresh endpoint, the SQL queries).
  - GitHub settings: secret scanning with push protection, and CI required to pass on `main`.
  - Migrations as their own step before a deploy.
  - A `LICENSE`, if the repository goes public (which licence is still to choose).
  - Pin tool versions at the root (e.g. a `mise.toml`): Node and uv aren't pinned today
    (CI uses Node 26); Python is in `pipeline/.python-version`, pnpm in `package.json`.
  - Not needed while solo and without PRs: PR template, CODEOWNERS, a release robot.
- Done 2026-12-18: the site deploys from GitHub Actions; MIT licence; Dependabot for security
  fixes only, with a week's wait on new releases (uv too, yt-dlp exempt); weekly CI;
  Semgrep before each deploy, which is the gate on `main` (no PRs, so no required checks); Node in `.node-version`, uv in `required-version`; a pre-push
  hook running the checks for the parts a push touches. GitHub's secret scanning with push
  protection and Dependabot security updates are on (2026-12-19). Migrations run as their own
  step before each deploy's build (2026-12-19).

## ~~Guardrails, a harness and agent context~~ — done 2026-12-15

- Agent context: root `AGENTS.md` (with `CLAUDE.md` importing it), `docs/comment-style.md`
  for the comment and logging rules, and project skills in `.claude/skills/`
  (`add-migration`, `add-site-query`).
- Guardrails: `.claude/settings.json` blocks reading real `.env` files and `git push`;
  hooks block destructive SQL on the dev database and lint every edited file; a Biome rule
  (`site/lint/interface-text.grit`) keeps interface text in `messages/en.json`; commit
  hooks run ruff, ty, Biome and tsc. Shazam's limits are respected in code: the throttle
  backs off on refusals and a scan stops when the recognizer keeps failing (tested).
- Harness: `scripts/check.sh` runs everything CI runs, including loading the sample data
  through the pipeline and the browser tests.
- Left for going remote: see the hosting idea above.

## ~~Drop album_songs.title_key — 2026-12-26~~ Done 2026-12-26 (migration 0024)

Albums match their songs in load now (`album_song_tracks`); the site stopped reading
`album_songs.title_key`. Once that site is live, a migration can drop the column and load can
stop writing it.

## Plug-and-play outside services — 2026-12-26

From the codebase review; worth doing when the next outside service, source or recognizer
comes in, since that is when one shared shape pays for itself.

- **One service client.** Every client repeats `__init__(http, throttle)` plus a
  `paced_request_json` wrapper, setlist.fm and MusicBrainz each turn a 404 into None by hand,
  and MusicBrainz has its own stamina retry and calls `throttle.wait()` rather than `paced`.
  An `http.ServiceClient(http, throttle, *, headers, retry_on)` with
  `get_json(url, params, missing_ok=False)` would hold all of it; `paced_request_json` would
  take `retry_on`. MusicBrainz's search markers (`SEARCHED_FOR`) belong in
  `services/musicbrainz.py`, not in the client.
- **Clients built in one place.** Clients and throttles are made in `context.py`, `cli/load.py`
  (a second MusicBrainz client), `cli/setlists.py`, `cli/compare.py` and the yt-dlp source;
  pacing intervals are half Settings, half constants. Every factory in `context.py`
  (`open_musicbrainz`, `open_setlistfm`, `open_acrcloud`, `recognizer_from(settings)`), every
  interval in one Settings group, and the `Context` dataclass in its own small module so
  services stop importing the module that builds everything. The recognizer is wired to
  Shazam there.
- **One "ask what's missing" loop.** `_ask_each` (musicbrainz), `ask_in_batches` and its
  copies (wikimedia, wikidata countries), the catalog's details and artist names, and the
  albums refresh each hand-roll "ask the missing keys, autosave, say whether complete", and
  each stops differently in an outage. One `storage.ask_missing(answers, keys, ask, save, *,
  batch_size, errors, streak)`.
- **Ids not tied to Apple.** `Track` has `apple_track_id`, `apple_album_id`,
  `apple_artist_id`, which reach `db/rows.py`, `db/facts.py` (`provider <> APPLE_MUSIC`), the
  catalog store and credits; `lacks_details` hard-codes the Shazam key. A `Track.ids` mapping
  as `SongFacts.ids` already has (a before-validator reading the old keys), with the details
  fetcher picked by key prefix. Needs a migration.
- **The CLI only prints.** `cli/load.py` decides migrate-or-refuse, takes the fetch lock,
  fetches, loads, refreshes the site and picks the exit code; `cli/setlists.py` and
  `cli/compare.py` too. A `services/load.py: run_load(...) -> LoadOutcome`, and the same for
  the others.
- **The database layer only writes.** `db/load.py` and `db/live.py` read show and band files,
  listings, runs, concerts and albums themselves; a `LoadInput` read in services would let
  `load_all` only write and be tested without a data tree. `db/live._load_band` (~80 lines)
  could hand its rows to a pure `concert_rows(listing, radio)`.
- **Smaller.** One clip-scan helper for `services/analyze.py` and `services/compare.py`; one
  `RequestBudget(store, artifact, limit, window_s)` for ACRCloud's lifetime and setlist.fm's
  daily budgets; `storage.readable_runs()` and `bands.load_all()` for loops written four
  times; `MusicBrainzData` parsing each id once rather than on every lookup; and the old
  format shims (`setlists/fetch.py` converters run on every sync, `read_versions` used only by
  tests, `fill_missing_keys` on every load, the `MB_PLAIN_SEARCHES` upgrade checks) removed
  once every cache has been rewritten.
