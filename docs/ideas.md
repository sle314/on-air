# Ideas for later

Work I'd like to do some day, not yet planned. Newest at the top. When one is picked up, it
moves to a plan in `docs/tasks/` and is crossed off here.

## No play count on episodes listed under a song — 2026-12-16

- Where episodes are listed for a song (the song page's "Where it was played", and a song's
  row opened to its episodes), drop the "1 play" count: a song is assumed to play once per
  episode, so the number says nothing.
- To settle: show the count only when it's more than one, so the rare episode that played
  a song twice still says so, or drop it always.

## Simpler "incomplete" note, and a page of unchecked audio — 2026-12-15

- On episode pages and opened rows, drop "3 clips of 120 could not be checked": just say
  the episode is possibly incomplete and some songs may be missing (a clip that couldn't
  be checked may have had no song in it at all).
- Store which clips couldn't be checked, not only how many: the database keeps just the
  counts today (`analysis_runs.clips` and `failed`). Keep each failed clip's position in
  the audio (and why it failed, if known).
- A page listing incomplete episodes, each with the timestamps that couldn't be analysed,
  e.g. to re-run just those clips later or listen to them by hand.
- Decided (2026-12-15): the page is public. Each episode links to the episode itself (its
  page and its Mixcloud listen link), not to the exact point in the audio.

## Indent opened rows more — 2026-12-15

- Rows opened under a row still sit too close to their parent, so scrolling an opened list
  looks like one flat list. Indent them further, and move the guide line on their left
  further right too (today the panel is `ml-4 border-l pl-6` in
  `site/src/components/drill-list.tsx`).

## Say what `load` added — 2026-12-15

- `audio-scraper load` prints only totals today ("Loaded 1 shows, 456 listed episodes, 12
  analysed episodes and 490 plays"), the same on every run. Make it list what's new since
  the last load: new shows, new episodes, and episodes newly analysed (or re-analysed),
  each by name and air date, with how many songs they added.
- To settle: how "new" is told apart (compare with what's in the database before loading,
  inside the same transaction); a short summary by default with the full list behind a
  flag when many episodes are new, e.g. after a backfill.

## Page through the show overview's lists — 2026-12-15

- The overview shows the top 10 songs, artists and episodes, each with a link to its full
  tab. Let each list page on in place, 10 per page, instead of ending at 10.
- Pagination rather than "Load more" (user's lean): the page keeps its height, so the lists
  below don't move, and each list's page can live in the URL.
- To settle: one page parameter per list (e.g. `songs=2&artists=1`); whether paging reloads
  just that list or the whole page; whether the links to the full tabs stay.

## Filter songs and artists by country of origin — 2026-12-15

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
- To settle: country of the artist vs. where the recording was released; artists with no
  match.

## Stats for a date range, or for picked episodes — 2026-12-15

- A date range picker on a show's stats: top songs and artists counted only from episodes
  aired in that range (e.g. one year, or one season).
- A page where you pick episodes (or shows) yourself and get the same stats for just those.
- To settle: keep the range or the picked list in the URL so a view can be shared and
  bookmarked; whether the full song and artist tables follow the range too; how the picker
  works on phones; whether picked episodes can span several shows.

## Spotify playlists for episodes — 2026-12-15

- Make a Spotify playlist of each episode's songs, in the order they were played, and link it
  from the episode page.
- Matching songs to Spotify: most stored songs already have an ISRC (319 of 334 on
  2026-12-15), which Spotify search takes as `isrc:<code>`; fall back to artist and title
  for the rest, and leave out what doesn't match rather than guess.
- To settle: whose account owns the playlists, and whether playlists are made when an
  episode is loaded or on demand; Spotify's API terms and limits for creating many
  playlists; keeping a playlist up to date when an episode is re-analysed.
- Maybe also a playlist per show (most played, or everything).

## Hosting, database and deployment — 2026-12-15

- Put the site online: Vercel for the site, a hosted Postgres (e.g. Neon) for the data.
- How the database gets there: whether the pipeline writes straight to the hosted database or
  a local one is copied up after each load, and how the site's refresh is triggered then.
- Deployment: build and deploy from `main`, with the site's read-only login and the admin
  login kept apart, and no secrets in the repository.
- Going remote (GitHub), fitted to working solo on
  `main` without PRs:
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
    (CI uses Node 24); Python is in `pipeline/.python-version`, pnpm in `package.json`.
  - Not needed while solo and without PRs: PR template, CODEOWNERS, a release robot.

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
- Next: test ACRCloud's trial on 2–3 episodes already analysed with Shazam (their audio is in
  `pipeline/data/audio/`) and compare what each finds, especially ex-Yugoslav music.
