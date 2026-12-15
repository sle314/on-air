# Ideas for later

Work I'd like to do some day, not yet planned. Newest at the top. When one is picked up, it
moves to a plan in `docs/tasks/` and is crossed off here.

## Hosting, database and deployment — 2026-12-15

- Put the site online: Vercel for the site, a hosted Postgres (e.g. Neon) for the data.
- How the database gets there: whether the pipeline writes straight to the hosted database or
  a local one is copied up after each load, and how the site's refresh is triggered then.
- Deployment: build and deploy from `main`, with the site's read-only login and the admin
  login kept apart, and no secrets in the repository.

## Guardrails, a harness and agent context — 2026-12-15

- A proper starting point for coding agents: one `AGENTS.md` at the repo root (with a
  `CLAUDE.md` that imports it) covering what the project is, how the pipeline and the site
  fit together, the commands to run, and the rules to follow. Today only `site/AGENTS.md`
  exists, written by Next.js, plus the root `README.md`.
- Guardrails: hooks and checks that keep agents inside the rules, e.g. no evading Shazam's
  limits, no pushing without approval, read-only database login for the site, checks before
  a commit.
- A harness: a repeatable way to run and verify the whole thing end to end (pipeline on a
  sample, site against the fixtures, browser checks) so a change can be proven working.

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
- Next: test ACRCloud's trial on 2–3 episodes already analysed with Shazam (their audio is in
  `pipeline/data/audio/`) and compare what each finds, especially ex-Yugoslav music.
