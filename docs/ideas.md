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
