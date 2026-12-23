# Ideas for later

Work I'd like to do some day, not yet planned. Newest at the top. When one is picked up, it
moves to a plan in `docs/tasks/` and is crossed off here.

## Sign in and mark the concerts you went to — 2026-12-23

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

## A home button in the header — 2026-12-23

- The top left is a plain text link home; make it a proper home button (an icon, or the
  site's mark with the name), easy to hit on a phone.

## Open the stats on Highlights — 2026-12-23

- The stats page opens on Most played (`STATS_PATHS.played` is `/stats`,
  `site/src/stats/stats-query.ts`); open it on Highlights instead, with Most played as the
  second tab. Every link built by `statsHref` and the nav link follow the default.

## A favicon of our own — 2026-12-23

- `site/src/app/favicon.ico` is still the starter icon; make one for on-air, plus an
  `icon` and `apple-icon` in the app folder, in light and dark.

## Link previews (WhatsApp, Slack, social) — 2026-12-23

- Shared links show a small card at best: `seo/metadata.ts` sets Open Graph and a
  `summary` Twitter card, with an image only when the page has artwork.
- Make `opengraph-image` routes that draw a preview for every page (show, episode, song,
  artist, stats): title, a figure or two, the artwork when there is one, the site's look.
  Then a `summary_large_image` card. Check how WhatsApp and Slack crop and cache them.

## Artists sharing one name — 2026-12-23

- Two artists with the same name (several bands are called Jungle) could have their songs
  mixed on one page: namesakes merge by folded name when nothing tells them apart
  (`pipeline/src/on_air/db/namesakes.py`).
- Checked 2026-12-23 on the dev data: Jungle's 16 songs are all the UK duo's, so nothing is
  mixed today. Worth a guard anyway: keep namesakes apart when their MusicBrainz ids
  differ, and list same-named artists for a look. Related: the series and events plan merges
  artists that share one MusicBrainz id (`docs/tasks/series-events.md`), the opposite case.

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

## Paid song recognition: options and cost — 2026-12-15

- Compare paid recognition services against today's free setup.
- Estimate what recognising the initial batch of episodes would cost with each (e.g. the
  456 episodes of Glazbeni kurikulum and the other shows to backfill), given how many clips
  each episode is cut into.
- Weigh accuracy, rate limits and terms of use, not only price.

Findings (2026-12-15):
- The backlog: 444 episodes, about 742 hours; about 44,700 clips at today's density (12 s per
  minute), about 222,600 for every 12 s.
- AudD (published prices): $5 per 1,000 requests, billed per 12 s checked. About $225 at
  today's density, about $110 at one clip per 2 minutes, about $950 for every 12 s. Too
  expensive for this project.
- ACRCloud: prices only after sign-up. Its "File Scanning" takes whole episode files and
  returns a timestamped tracklist. 14-day trial, no card, but the trial also ends when its
  usage limit (shown at sign-up) is reached, and extra accounts to get around that are
  against its terms. Good for testing quality, probably not for the whole backlog.
- Shazam has no server API (ShazamKit runs only inside apps); Gracenote, Audible Magic and
  Pex are enterprise sales only.
- ACRCloud console prices (read 2026-12-15), clip-by-clip "Audio & Video Recognition", per
  1,000 *valid* (matched) requests a month: $3 for the first 20k, $2.50 next 25k, $2.20
  next 55k, $1.70 above; +80% for matching against ACRCloud's music catalogue (needed), +20%
  for Spotify/Deezer IDs (not needed); up to 20% off for showing their brand. File Scanning
  costs the same per request but +100% for the catalogue.
- Our clips match 87% of the time, so the backlog is about 38,900 valid requests: about $190
  in one month at today's density, about $105 at one clip per 2 minutes. Spreading over
  months costs more, since every month starts at the dearest tier.
- Trial: 1,000 recognition requests (about 10 episodes at today's density), 2 per second;
  File Scanning only 1 hour of audio in total.
- The trial costs nothing: no card is bound, and when it ends (14 days or 1,000 requests)
  requests just stop. Don't add a card until deciding to pay. One account only: duplicate
  accounts to stretch the trial are against ACRCloud's terms and against this project's rule
  of not getting around services' limits.
- Cheapest legitimate plan: keep Shazam (free) for the backfill, then send only the clips it
  missed (about 13%, about 5,800 clips) to ACRCloud, which bills only matches: roughly
  $10–30. Alternatives: every clip at one per 2 minutes (about $105), or stay free and
  accept the gaps.
- How to test (trial account created 2026-12-15): create a project under
  Audio & Video Recognition → Projects with the "ACRCloud Music" bucket and without 3rd-party
  ID integration; put its host, access key and secret in `pipeline/.env`. Then add an
  ACRCloud recognizer to the pipeline (recognition services are swappable), capped at about
  900 requests, run it on 3 episodes already analysed with Shazam (e.g. 11 Dec, 4 Dec and
  13 Nov 2026), plus the clips Shazam missed, and compare what each finds.
- Built (2026-12-16): `on-air compare <links> [--gaps]` asks ACRCloud about episodes
  Shazam has analysed (every clip, or only Shazam's gaps) and prints what each found; capped
  at 900 requests in all, counted on disk. Next: put the trial project's keys in
  `pipeline/.env`, run it with `--gaps` on 2–3 episodes, then on every clip of one, and
  compare, especially ex-Yugoslav music.
