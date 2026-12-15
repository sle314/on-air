import json
import os
import subprocess
import sys
from pathlib import Path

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


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        ("ls", "allow"),
        ('psql postgres://x@localhost:5440/audio_scraper -c "drop table plays"', "deny"),
        ('psql -c "truncate tracks"', "deny"),
        ('psql -c "DROP DATABASE audio_scraper"', "deny"),
        ('psql .../audio_scraper -c "delete from plays"', "deny"),
        ('psql .../audio_scraper -c "delete from plays where id = 1"', "allow"),
        ('psql .../audio_scraper_fixtures -c "drop table plays"', "allow"),
        ("dropdb audio_scraper", "deny"),
        ("dropdb audio_scraper_fixtures", "allow"),
        ('docker compose exec db psql -U audio_scraper -c "drop database audio_scraper"', "deny"),
        ('git commit -m "drop table docs"', "allow"),
    ],
)
def test_guard_blocks_only_destructive_sql_on_the_dev_database(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


def test_lint_hook_ignores_files_it_does_not_lint() -> None:
    result = run_hook("lint-edited-file.py", {"tool_input": {"file_path": str(ROOT / "README.md")}})
    assert result.returncode == 0


def test_lint_hook_ignores_payloads_without_a_file() -> None:
    assert run_hook("lint-edited-file.py", {"tool_input": {}}).returncode == 0
