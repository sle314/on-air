#!/usr/bin/env bash
# Scans the code with Semgrep's default rules and fails on any finding.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
image="semgrep/semgrep:1.189.0@sha256:2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40"

# As the checkout's owner, so git inside the container lists the tracked files.
# Ruff's S608 already checks the pipeline's SQL text with a reason per exception; the other
# excluded rules are for asyncpg, SQLAlchemy and old Pythons, none of which are used here.
exec docker run --rm --user "$(id -u):$(id -g)" --env HOME=/tmp \
  --volume "$root:/src:ro" --workdir /src "$image" \
  semgrep scan --config p/default --metrics off --error \
  --exclude-rule python.lang.security.audit.formatted-sql-query.formatted-sql-query \
  --exclude-rule python.lang.security.audit.sqli.asyncpg-sqli.asyncpg-sqli \
  --exclude-rule python.sqlalchemy.security.sqlalchemy-execute-raw-query.sqlalchemy-execute-raw-query \
  --exclude-rule python.lang.compatibility.python37.python37-compatibility-importlib2
