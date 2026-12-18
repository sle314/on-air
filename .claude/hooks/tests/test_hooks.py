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


def guard_decision(command: str, cwd: Path | None = None) -> str:
    payload = {"tool_input": {"command": command}, **({"cwd": str(cwd)} if cwd else {})}
    output = run_hook("guard-sql.py", payload).stdout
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
    ("command", "decision"),
    [
        (
            f'psql {FIXTURES} -c "select 1"; psql -h localhost -U audio_scraper -c "truncate x"',
            "deny",
        ),
        ('echo PGDATABASE=audio_scraper_fixtures; psql -c "truncate plays"', "deny"),
        ('export PGDATABASE=audio_scraper_fixtures; psql -c "truncate plays"', "deny"),
        (f'psql {FIXTURES} -c "select 1" && psql {FIXTURES} -c "truncate plays"', "allow"),
        (f'psql {DEV} -c "select 1"; psql {FIXTURES} -c "truncate plays"', "allow"),
        (f'psql {FIXTURES} -c "select 1"; psql {DEV} <<SQL\ndelete from plays;\nSQL', "deny"),
        (f'psql {FIXTURES} <<SQL\ndelete from plays;\nSQL\npsql {DEV} -c "select 1"', "allow"),
        (f"psql {FIXTURES} -c '\\c audio_scraper' -c 'truncate plays'", "deny"),
        (f"psql {FIXTURES} -c '\\connect audio_scraper' -c 'truncate plays'", "deny"),
        (f"psql {DEV} -c '\\c audio_scraper_fixtures' -c 'truncate plays'", "allow"),
        (f'psql {DEV} -c "select \'" -c "truncate plays"', "deny"),
        (f"psql {FIXTURES} <<SQL\n\\c audio_scraper \\\\ truncate plays;\nSQL", "deny"),
        (f"psql {FIXTURES} -c \"\\! psql -c 'truncate plays'\"", "deny"),
        ('psql -qc "truncate plays"', "deny"),
        (f'psql -Xqc "truncate plays" {FIXTURES}', "allow"),
        (f'psql -d {FIXTURES} -c "truncate plays" 2>/dev/null', "allow"),
        (f'psql {FIXTURES} -c "truncate plays" 2>&1 | tee load.log', "allow"),
        (f'psql {DEV} <<< "truncate plays"', "deny"),
        (f"cat <<SQL | psql {DEV}\ntruncate plays;\nSQL", "deny"),
        (f"cat <<SQL | psql {FIXTURES}\ntruncate plays;\nSQL", "allow"),
        (f'psql {DEV} -c "select 1" | grep -i "drop table"', "allow"),
        (f'psql {DEV} -c "select 1"; echo "truncate plays"', "allow"),
    ],
)
def test_guard_judges_each_psql_run_on_its_own(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        (
            'docker compose exec db sh -c "psql -U audio_scraper -c \\"truncate plays\\""',
            "deny",
        ),
        ("bash -lc 'psql -U audio_scraper -c \"truncate plays\"'", "deny"),
        ('zsh -c \'psql -c "select 1"; psql -c "drop table plays"\'', "deny"),
        (f"sh -c \"psql {FIXTURES} -c 'truncate plays'\"", "allow"),
        ('bash -c "docker compose down -v"', "deny"),
        ("eval \"psql -c 'truncate plays'\"", "deny"),
        ("bash -c 'echo truncate plays'", "allow"),
    ],
)
def test_guard_looks_inside_shell_command_strings(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


@pytest.mark.parametrize(
    ("sql", "decision"),
    [
        ("drop owned by audio_scraper", "deny"),
        ("drop index plays_track_id_idx", "deny"),
        ("drop index concurrently plays_track_id_idx", "deny"),
        ("drop function track_stats() cascade", "deny"),
        ("drop type play_kind cascade", "deny"),
        ("drop sequence plays_id_seq cascade", "deny"),
        ("drop extension pg_trgm cascade", "deny"),
        ("reassign owned by audio_scraper to postgres", "deny"),
        ("create index plays_track_id_idx on plays (track_id)", "allow"),
    ],
)
def test_guard_blocks_every_destructive_form(sql: str, decision: str) -> None:
    assert guard_decision(f'psql {DEV} -c "{sql}"') == decision
    assert guard_decision(f'psql {FIXTURES} -c "{sql}"') == "allow"


@pytest.fixture
def sql_tree(tmp_path: Path) -> Path:
    scripts = tmp_path / "scripts"
    scripts.mkdir()
    (scripts / "wipe.sql").write_text("truncate plays;\n")
    (scripts / "relative.sql").write_text("select 1;\n\\ir wipe.sql\n")
    (scripts / "relative_long.sql").write_text("\\include_relative wipe.sql\n")
    (scripts / "harmless.sql").write_text("select 1;\n")
    (scripts / "to_dev.sql").write_text("\\c audio_scraper\n")
    return tmp_path


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        (f"psql {DEV} -c '\\i scripts/wipe.sql'", "deny"),
        (f"psql {DEV} -c '\\include scripts/wipe.sql'", "deny"),
        (f"psql {FIXTURES} -c '\\i scripts/wipe.sql'", "allow"),
        (f"psql {DEV} -f scripts/relative.sql", "deny"),
        (f"psql {DEV} -f scripts/relative_long.sql", "deny"),
        (f"psql {FIXTURES} -f scripts/relative.sql", "allow"),
        (f"psql {DEV} -c '\\i scripts/missing.sql'", "allow"),
        (f"psql {DEV} -c '\\i scripts/harmless.sql'", "allow"),
        (f"psql {FIXTURES} -f scripts/to_dev.sql -c 'truncate plays'", "deny"),
        (f"cat scripts/wipe.sql | psql {DEV}", "deny"),
        (f"cat scripts/wipe.sql | psql {FIXTURES}", "allow"),
        (f'psql {DEV} -c "$(cat scripts/wipe.sql)"', "deny"),
        (f'git diff scripts/wipe.sql; psql {DEV} -c "select 1"', "allow"),
        (f'psql {DEV} -c "select 1"; cat scripts/wipe.sql', "allow"),
    ],
)
def test_guard_follows_sql_files_from_where_psql_runs(
    sql_tree: Path, command: str, decision: str
) -> None:
    assert guard_decision(command, cwd=sql_tree) == decision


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
        ("sudo docker compose down -v", "deny"),
        ("COMPOSE_FILE=compose.yaml docker compose down -v", "deny"),
        ("echo 'docker compose down -v'", "allow"),
        ("git commit -m 'Note that docker compose down -v wipes the db'", "allow"),
    ],
)
def test_guard_protects_the_database_volume(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


COMMIT_BODY = "Block truncate through psql in the guard\n\nDrop the old view; delete from tracks.\n"


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        (f"git commit -m \"$(cat <<'EOF'\n{COMMIT_BODY}EOF\n)\"", "allow"),
        (f"gh pr create --title x --body \"$(cat <<'EOF'\n{COMMIT_BODY}EOF\n)\"", "allow"),
        (f"git commit -F - <<'EOF'\n{COMMIT_BODY}EOF", "allow"),
        (f"cat > notes.md <<'EOF'\n{COMMIT_BODY}EOF", "allow"),
        ('bash -c "psql audio_scraper <<EOF\ntruncate tracks;\nEOF\n"', "deny"),
        ("bash <<'SH'\npsql audio_scraper -c \"truncate tracks\"\nSH", "deny"),
        ("bash <<'SH'\npsql audio_scraper -c \"select 1\"\nSH", "allow"),
        ("echo 'psql -c \"truncate tracks\"' | sh", "deny"),
        ("bash <<< \"psql -c 'truncate tracks'\"", "deny"),
    ],
)
def test_guard_reads_heredocs_by_who_receives_them(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


@pytest.mark.parametrize(
    ("sql", "decision"),
    [
        ("do $$ begin delete from tracks; end $$", "deny"),
        ("do $body$ begin truncate tracks; end $body$", "deny"),
        ("do $$ begin execute $q$truncate tracks$q$; end $$", "deny"),
        ("do 'begin delete from tracks; end'", "deny"),
        ("do 'begin execute ''truncate tracks''; end'", "deny"),
        (
            "create function f() returns void language sql as 'delete from tracks'; select f()",
            "deny",
        ),
        ("create function f() returns void as $$ update tracks set a = 1 $$ language sql", "deny"),
        ("do $$ begin delete from tracks where id = 1; end $$", "allow"),
        ("create function f() returns int as $$ select 1 $$ language sql", "allow"),
        ("select 'delete from tracks' as note", "allow"),
        ("select 'truncate tracks' \\gexec", "deny"),
        ("select format('trun'||'cate %I', 'tracks') \\gexec", "deny"),
        ("select 'truncate tracks' as q \\gset", "deny"),
        ('update"tracks"set a = 1', "deny"),
        ('update "tracks" set a = 1 where id = 1', "allow"),
    ],
)
def test_guard_reads_code_inside_literals(sql: str, decision: str) -> None:
    assert guard_decision(f"psql {DEV} <<'SQL'\n{sql};\nSQL") == decision
    assert guard_decision(f"psql {FIXTURES} <<'SQL'\n{sql};\nSQL") == "allow"


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        (f"psql {DEV} -v cmd='truncate tracks' -c ':cmd'", "deny"),
        (f"psql {DEV} --set=cmd='truncate tracks' -c ':cmd'", "deny"),
        (f"psql {FIXTURES} -v cmd='truncate tracks' -c ':cmd'", "allow"),
        (f"psql {DEV} -v ON_ERROR_STOP=1 -c 'select 1'", "allow"),
        (f"psql {DEV} <<'SQL'\n\\set cmd 'truncate tracks'\n:cmd;\nSQL", "deny"),
        (f"psql {DEV} <<'SQL'\n\\set id 1\nselect :id;\nSQL", "allow"),
        (f"psql -c '\\gexec' {DEV}", "deny"),
        (f"psql {FIXTURES} -c \"select 'truncate tracks' \\gexec\"", "allow"),
    ],
)
def test_guard_reads_psql_variables_and_generated_sql(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        ("env FOO=1 docker compose down -v", "deny"),
        ("env docker compose down -v", "deny"),
        ("time docker compose down -v", "deny"),
        ("command docker compose down -v", "deny"),
        ("nice docker compose down -v", "deny"),
        ("echo db | xargs docker volume rm", "allow"),
        ("echo x | xargs docker compose down -v", "deny"),
        ("(docker compose down -v)", "deny"),
        ("if true; then docker compose down -v; fi", "deny"),
        ("docker --context default compose down -v", "deny"),
        ("docker -H unix:///var/run/docker.sock compose down --volumes", "deny"),
        ("/usr/local/bin/docker compose down -v", "deny"),
        ("docker compose down -t 5 -v", "deny"),
        ("docker volume rm $(docker volume ls -q)", "deny"),
        ("docker volume rm `docker volume ls -q`", "deny"),
        ("docker --context default compose up -d db", "allow"),
        ("env FOO=1 docker compose down", "allow"),
        ("git commit -m 'docker compose down -v now needs a yes'", "allow"),
        ('echo "run docker compose down -v to reset"', "allow"),
    ],
)
def test_guard_finds_docker_behind_wrappers(command: str, decision: str) -> None:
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
