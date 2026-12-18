#!/usr/bin/env bash
# Runs every check CI runs, locally: `scripts/check.sh [pipeline|site]` (both by default).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
part="${1:-all}"
fixtures_url="${FIXTURES_DATABASE_URL:-postgres://audio_scraper_site:audio_scraper_site@localhost:5440/audio_scraper_fixtures}"

case "$part" in
  all | pipeline | site) ;;
  *) echo "Unknown part: $part (pipeline, site, or nothing for both)" >&2; exit 2 ;;
esac

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

step "Postgres"
docker compose -f "$root/compose.yaml" up -d --wait db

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
  uv run pytest ../.claude/hooks/tests --no-cov -p no:cacheprovider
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
  # The sample runs go through the pipeline's own `load`, so this also proves loading works.
  step "site: sample data"; pnpm db:fixtures
  step "site: build";       DATABASE_URL="$fixtures_url" pnpm build
  step "site: browser tests"; DATABASE_URL="$fixtures_url" pnpm e2e
fi

step "All checks passed"
