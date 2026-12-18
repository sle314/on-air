import json
import os
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

import pytest

HOOKS = Path(__file__).resolve().parents[1]
ROOT = HOOKS.parents[1]


def run_hook(script: str, payload: dict) -> subprocess.CompletedProcess[str]:
    return subprocess.run(  # noqa: S603
        [sys.executable, str(HOOKS / script)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        check=False,
        env={**os.environ, "CLAUDE_PROJECT_DIR": str(ROOT)},
    )


def guard_decision(command: str) -> str:
    output = run_hook("guard-sql.py", {"tool_input": {"command": command}}).stdout
    return json.loads(output)["hookSpecificOutput"]["permissionDecision"] if output else "allow"


DEV = "postgres://audio_scraper:pw@localhost:5440/audio_scraper"
FIXTURES = "postgres://audio_scraper:pw@localhost:5440/audio_scraper_fixtures"
TEST_DB = "postgres://audio_scraper:pw@localhost:5440/test_0123abcd4567"


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        ("ls", "allow"),
        ('git commit -m "drop table docs"', "allow"),
        (f'psql {DEV} -c "select * from plays"', "allow"),
        ('psql postgres://x@localhost:5440/audio_scraper -c "drop table plays"', "deny"),
        ('psql -c "truncate tracks"', "deny"),
        ('psql -c "DROP DATABASE audio_scraper"', "deny"),
        ('psql .../audio_scraper -c "delete from plays"', "deny"),
        ('psql .../audio_scraper -c "delete from plays where id = 1"', "allow"),
        ('psql .../audio_scraper_fixtures -c "drop table plays"', "allow"),
        ("dropdb audio_scraper", "deny"),
        ("dropdb", "deny"),
        ("dropdb audio_scraper_fixtures", "allow"),
        ("dropdb -h localhost -p 5440 -U audio_scraper test_0123abcd4567", "allow"),
        ('docker compose exec db psql -U audio_scraper -c "drop database audio_scraper"', "deny"),
        ('psql -d postgres -c "drop database if exists test_site_abc123"', "allow"),
        ('psql -d postgres -c "drop database audio_scraper"', "deny"),
    ],
)
def test_guard_judges_the_basic_cases(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        (f'psql {DEV} -c "delete from plays; delete from tracks where id = 1"', "deny"),
        (f'psql {DEV} -c "delete from tracks where id = 1; select 1"', "allow"),
        (f'psql {DEV} -c "delete from plays -- where id = 1"', "deny"),
        (f"psql {DEV} -c \"delete from plays; select 'where'\"", "deny"),
        (f'psql {DEV} -c "update tracks set title = null"', "deny"),
        (f'psql {DEV} -c "UPDATE tracks SET title = null WHERE id = 1"', "allow"),
        (f'psql {DEV} -c "insert into t values (1) on conflict (id) do update set x = 1"', "allow"),
        (f'psql {DEV} -c "drop view track_stats"', "deny"),
        (f'psql {DEV} -c "drop materialized view track_stats"', "deny"),
        (f'psql {DEV} -c "drop schema public cascade"', "deny"),
        (f'psql {DEV} -c "alter table plays drop column track_id"', "deny"),
        (f'psql {DEV} -c "alter table plays add column note text"', "allow"),
        (f'psql {FIXTURES} -c "update tracks set title = null; drop view track_stats"', "allow"),
        (f'psql {TEST_DB} -c "alter table plays drop column track_id"', "allow"),
        (f'psql -d {FIXTURES} -c "truncate plays"', "allow"),
        (f'psql --dbname={FIXTURES} -c "truncate plays"', "allow"),
        ('psql "host=localhost dbname=audio_scraper_fixtures" -c "truncate plays"', "allow"),
        ('psql "host=localhost dbname=audio_scraper" -c "truncate plays"', "deny"),
        ('PGDATABASE=audio_scraper_fixtures psql -U audio_scraper -c "truncate plays"', "allow"),
        ('psql "$DATABASE_URL" -c "truncate plays"', "deny"),
        (f'psql {FIXTURES} -c "truncate plays" && psql {DEV} -c "truncate plays"', "deny"),
        (f'echo "truncate plays" | psql {DEV}', "deny"),
        (f"psql {DEV} <<'SQL'\nbegin;\ndelete from plays;\ncommit;\nSQL", "deny"),
        (f"psql {DEV} <<SQL\ndelete from plays where id = 1;\nSQL", "allow"),
        (f"psql {FIXTURES} <<SQL\ndelete from plays;\nSQL", "allow"),
        (f"psql {FIXTURES} <<SQL\n\\c audio_scraper\ndelete from plays;\nSQL", "deny"),
    ],
)
def test_guard_judges_each_statement_against_the_database_it_reaches(
    command: str, decision: str
) -> None:
    assert guard_decision(command) == decision


@pytest.mark.parametrize(
    ("sql", "database", "decision"),
    [
        ("select 1;\ndelete from plays;\n", DEV, "deny"),
        ("delete from plays where id = 1;\n", DEV, "allow"),
        ("drop view track_stats;\n", FIXTURES, "allow"),
    ],
)
def test_guard_reads_sql_files(tmp_path: Path, sql: str, database: str, decision: str) -> None:
    script = tmp_path / "change.sql"
    script.write_text(sql)
    assert guard_decision(f"psql {database} -f {script}") == decision
    assert guard_decision(f"psql {database} < {script}") == decision


def test_guard_allows_a_sql_file_that_does_not_exist(tmp_path: Path) -> None:
    assert guard_decision(f"psql {DEV} -f {tmp_path / 'missing.sql'}") == "allow"


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        ("docker compose down", "allow"),
        ("docker compose up -d db", "allow"),
        ("docker compose down -v", "deny"),
        ("docker compose down --volumes", "deny"),
        ("docker compose -f compose.yaml down --remove-orphans -v", "deny"),
        ("docker-compose down -v", "deny"),
        ("docker compose down && ls -v", "allow"),
        ("docker volume rm audio-scraper_db-data", "deny"),
        ("docker volume rm -f audio-scraper_db-data", "deny"),
        ("docker volume rm some-other-volume", "allow"),
        ("docker volume prune -f", "deny"),
        ("docker system prune --volumes", "deny"),
        ("docker system prune", "allow"),
        ("docker volume ls", "allow"),
    ],
)
def test_guard_protects_the_database_volume(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


def test_lint_hook_ignores_files_it_does_not_lint() -> None:
    result = run_hook("lint-edited-file.py", {"tool_input": {"file_path": str(ROOT / "README.md")}})
    assert result.returncode == 0


def test_lint_hook_ignores_payloads_without_a_file() -> None:
    assert run_hook("lint-edited-file.py", {"tool_input": {}}).returncode == 0


def test_lint_hook_reports_what_it_cannot_fix() -> None:
    probe = ROOT / "pipeline" / f"lint_hook_probe_{uuid4().hex}.py"
    probe.write_text("def probe() -> int:\n    return undefined_name\n")
    try:
        result = run_hook("lint-edited-file.py", {"tool_input": {"file_path": str(probe)}})
    finally:
        probe.unlink()
    assert result.returncode == 2
    assert "F821" in result.stderr
