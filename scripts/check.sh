#!/usr/bin/env bash
# Runs every check CI runs, locally: `scripts/check.sh [pipeline|site|semgrep] [--quick]` (all by
# default). --quick leaves out the site's sample data, build and browser tests, the slow part.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
part="${1:-all}"
quick="${2:-}"
fixtures_url="${FIXTURES_DATABASE_URL:-postgres://audio_scraper_site:audio_scraper_site@localhost:5440/audio_scraper_fixtures}"

case "$part" in
  all | pipeline | site | semgrep) ;;
  *) echo "Unknown part: $part (pipeline, site, semgrep, or nothing for all)" >&2; exit 2 ;;
esac
case "$quick" in
  "" | --quick) ;;
  *) echo "Unknown option: $quick (--quick or nothing)" >&2; exit 2 ;;
esac

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

if [[ "$part" != semgrep ]]; then
  step "Postgres"
  docker compose -f "$root/compose.yaml" up -d --wait db
fi

if [[ "$part" == all || "$part" == pipeline ]]; then
  cd "$root/pipeline"
  step "pipeline: install"; uv sync --locked
  step "pipeline: format";  uv run ruff format --check .
  step "pipeline: lint";    uv run ruff check .
  step "pipeline: types";   uv run ty check
  step "pipeline: tests";   uv run pytest
  step "Claude hooks: lint and tests"
  uv run ruff format --check ../.claude/hooks
  uv run ruff check ../.claude/hooks
  uv run pytest ../.claude/hooks/tests --no-cov -p no:cacheprovider --numprocesses=auto
fi

if [[ "$part" == all || "$part" == site ]]; then
  cd "$root/site"
  step "site: install"; pnpm install --frozen-lockfile
  step "site: schema matches the migrations";  pnpm db:check
  step "site: fold tables match the pipeline"
  uv run --project ../pipeline python scripts/unicode-tables.py
  git diff --exit-code src/search/unicode.generated.ts
  step "site: lint";        pnpm exec biome ci
  step "site: types";       pnpm typecheck
  step "site: tests";       pnpm test
  if [[ "$quick" != --quick ]]; then
    # The browser tests' build has sign-in on, with test keys.
    set -a; source e2e/sign-in.env; set +a
    # The sample runs go through the pipeline's own `load`, so this also proves loading works.
    step "site: sample data"; pnpm db:fixtures
    step "site: build";       DATABASE_URL="$fixtures_url" pnpm build
    step "site: browser tests"; DATABASE_URL="$fixtures_url" pnpm e2e
  fi
fi

if [[ "$part" == all || "$part" == semgrep ]]; then
  step "Semgrep"; "$root/scripts/semgrep.sh"
fi

step "All checks passed"
