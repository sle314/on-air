#!/usr/bin/env bash
# Says in $GITHUB_OUTPUT whether this deploy run should put its commit live (current=true).
# Every deployment starts Vercel's page cache empty, and refilling it is billed, so a run
# deploys only when no later commit on main changes the site and, with --changed, only when
# its own push changed what the site is built from.
#
#   scripts/deploy-is-current.sh [--changed]    (GITHUB_SHA, BEFORE: the push's base commit)
set -euo pipefail

# What a deployment is built from: the site, its Node version, and the migrations it runs.
built_from=(site .node-version pipeline/src/on_air/db/migrations)

history="${RUNNER_TEMP:-/tmp}/main-history"
rm -rf "$history"
# Commits and trees only: enough to see which paths each commit touched.
git clone --quiet --filter=blob:none --no-checkout --single-branch --branch main \
  "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git" "$history"
cd "$history"

changed_since() {
  [ -n "$(git rev-list -1 "$1..$2" -- "${built_from[@]}")" ]
}

current=true
if ! git merge-base --is-ancestor "$GITHUB_SHA" HEAD 2>/dev/null; then
  echo "::notice::main no longer holds this commit"
  current=false
elif changed_since "$GITHUB_SHA" HEAD; then
  echo "::notice::a later commit on main changes the site; its own run deploys it"
  current=false
elif [ "${1:-}" = --changed ] && [ "${GITHUB_EVENT_NAME:-}" = push ] &&
  git merge-base --is-ancestor "${BEFORE:-}" "$GITHUB_SHA" 2>/dev/null &&
  ! changed_since "$BEFORE" "$GITHUB_SHA"; then
  echo "::notice::this push changes nothing the site is built from, so the live site stays"
  current=false
fi
echo "current=$current" >> "$GITHUB_OUTPUT"
