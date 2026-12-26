import importlib.util
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from types import ModuleType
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


def load_guard() -> ModuleType:
    spec = importlib.util.spec_from_file_location("guard_sql", HOOKS / "guard-sql.py")
    assert spec
    assert spec.loader
    module = importlib.util.module_from_spec(spec)
    # Dataclasses look their module up by name to read its postponed annotations.
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


GUARD = load_guard()


def guard_decision(command: str, cwd: Path = ROOT) -> str:
    """In-process: a subprocess per case is too slow."""
    return "deny" if GUARD.judge(command, cwd) else "allow"


def hook_decision(command: str, cwd: Path | None = None) -> str:
    """The hook as Claude Code runs it: JSON in, a decision or nothing out."""
    payload = {"tool_input": {"command": command}, **({"cwd": str(cwd)} if cwd else {})}
    result = run_hook("guard-sql.py", payload)
    # A crash prints nothing, which would otherwise read as "allow".
    assert (result.returncode, result.stderr) == (0, "")
    output = result.stdout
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
        ("drop trigger plays_touch on plays", "deny"),
        ("drop function track_stats()", "deny"),
        ("drop procedure refresh_stats()", "deny"),
        ("drop routine refresh_stats", "deny"),
        ("drop rule plays_rule on plays", "deny"),
        ("drop policy plays_read on plays", "deny"),
        ("alter table plays disable trigger all", "deny"),
        ("merge into plays p using stale s on p.id = s.id when matched then delete", "deny"),
        ("copy plays to program 'gzip > plays.gz'", "deny"),
        ("copy plays from program 'cat plays.csv'", "deny"),
        ("create index plays_track_id_idx on plays (track_id)", "allow"),
        ("alter table plays enable trigger all", "allow"),
        (
            "merge into plays p using new s on p.id = s.id when not matched then insert values (1)",
            "allow",
        ),
        ("copy (select 1) to stdout", "allow"),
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
        (f"psql {DEV} -c '\\i scripts/missing.sql'", "deny"),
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


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        ("psql {dev} -f {missing}", "deny"),
        ("psql {dev} < {missing}", "deny"),
        ("echo 'drop table plays' > {missing} && psql {dev} -f {missing}", "deny"),
        ("psql -d audio_scraper_fixtures -f {missing}", "allow"),
        ("psql -d audio_scraper_fixtures < {missing}", "allow"),
        ("psql {dev} -c '\\i {missing}'", "deny"),
        ("psql -d audio_scraper_fixtures -c '\\i {missing}'", "allow"),
    ],
)
def test_guard_denies_a_sql_file_it_cannot_read_unless_the_database_is_a_throwaway(
    tmp_path: Path, command: str, decision: str
) -> None:
    missing = tmp_path / "missing.sql"
    assert guard_decision(command.format(dev=DEV, missing=missing)) == decision


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        ("pg_restore --clean -d audio_scraper dump.backup", "deny"),
        ("pg_restore -c -d audio_scraper dump.backup", "deny"),
        ("pg_restore -cd audio_scraper dump.backup", "deny"),
        ("pg_restore --clean --dbname=audio_scraper dump.backup", "deny"),
        ("pg_restore -d audio_scraper dump.backup", "allow"),
        ("pg_restore --clean -d audio_scraper_fixtures dump.backup", "allow"),
        ("pg_restore --clean dump.backup", "allow"),
        ("pg_restore -Fc -d audio_scraper dump.backup", "allow"),
        ("pg_restore -Fd -d audio_scraper_fixtures --clean dir", "allow"),
        ("pg_restore -fdump.sql --clean dump.backup", "allow"),
        ("pg_restore -C -c -d audio_scraper_fixtures dump.backup", "deny"),
        ("pg_restore --clean dump.backup | psql -d audio_scraper", "deny"),
        ("pg_restore --clean dump.backup | psql -d audio_scraper_fixtures", "allow"),
        ("pg_restore dump.backup | psql -d audio_scraper", "allow"),
    ],
)
def test_guard_denies_a_clean_restore_over_the_dev_database(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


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
        ("echo db | xargs docker volume rm", "deny"),
        ("docker volume ls -q | xargs docker volume rm", "deny"),
        ("docker volume ls -q | xargs -n1 docker volume rm -f", "deny"),
        ("docker volume ls -q | xargs docker volume inspect", "allow"),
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


@pytest.mark.parametrize(
    ("sql", "decision"),
    [
        ("select E'\\'' ; truncate artists", "deny"),
        ("select e'\\\\' ; truncate artists", "deny"),
        ("DO E'begin truncate artists; end'", "deny"),
        ("do language plpgsql 'begin truncate artists; end'", "deny"),
        ("do language \"plpgsql\" E'begin truncate artists; end'", "deny"),
        ("do E'begin execute E''truncate artists''; end'", "deny"),
        ("do E'begin execute \\'truncate artists\\'; end'", "deny"),
        ("set standard_conforming_strings = off; select '\\'' ; truncate artists", "deny"),
        ("select E'it\\'s' as note", "allow"),
        ("select E'a\\\\', 'truncate artists' as note", "allow"),
        ("select 'C:\\' as path, 'b' as note", "allow"),
        ("select name from artists where name = E'O\\'Brien'", "allow"),
    ],
)
def test_guard_reads_escape_strings(sql: str, decision: str) -> None:
    assert guard_decision(f"psql {DEV} <<'SQL'\n{sql};\nSQL") == decision
    assert guard_decision(f"psql {FIXTURES} <<'SQL'\n{sql};\nSQL") == "allow"


NONCONFORMING = "PGOPTIONS='-c standard_conforming_strings=off'"


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        (f"psql {DEV} -c '\\o |psql'", "deny"),
        (f"psql {DEV} -c '\\o |cat'", "deny"),
        (f"psql {DEV} -c '\\out |sh'", "deny"),
        (f"psql {DEV} -c \"select 'truncate plays' \\g |psql\"", "deny"),
        (f'psql {DEV} -c "select 1 \\gx | sh"', "deny"),
        (f"psql {DEV} -c '\\w |sh'", "deny"),
        (f"psql {DEV} -o '|sh' -c 'select 1'", "deny"),
        (f"psql {DEV} --output='|sh' -c 'select 1'", "deny"),
        (f"psql {DEV} -c \"\\copy plays to program 'sh'\"", "deny"),
        (f"psql {DEV} -c \"\\copy plays from program 'cat x'\"", "deny"),
        (
            f"{NONCONFORMING} psql {DEV} -c \"select '\\'' ; truncate x\"",
            "deny",
        ),
        (f"psql {FIXTURES} -c '\\o |cat'", "allow"),
        (f"psql {FIXTURES} -c '\\o |psql audio_scraper'", "deny"),
        (f"psql {FIXTURES} -c \"\\copy plays to program 'cat'\"", "allow"),
        (f"psql {DEV} -c '\\o out.txt' -c 'select 1'", "allow"),
        (f"psql {DEV} -o out.txt -c 'select 1'", "allow"),
        (f"psql {DEV} -c \"\\copy plays to 'plays.csv' csv header\"", "allow"),
        (f"psql {DEV} -c 'select 1 \\g out.txt'", "allow"),
    ],
)
def test_guard_blocks_shell_commands_run_from_psql(command: str, decision: str) -> None:
    assert guard_decision(command) == decision


@pytest.mark.parametrize(
    "command",
    [
        f"git commit -m \"$(cat <<'EOF'\n{COMMIT_BODY}EOF\n)\"",
        f"git commit -F - <<'EOF'\n{COMMIT_BODY}EOF",
        f"gh pr create --title x --body \"$(cat <<'EOF'\n{COMMIT_BODY}EOF\n)\"",
        "cd pipeline && uv run pytest",
        "scripts/check.sh pipeline",
        "cd site && pnpm check && pnpm db:fixtures && pnpm build && pnpm e2e",
        "cd pipeline && uv run on-air load && uv run on-air backfill",
        "cd pipeline && uv run on-air index",
        f"psql {DEV} -c '\\d plays'",
        f"psql {DEV} -c '\\dt'",
        f"psql {DEV} -c \"select $$x$$ as a, 'truncate' as b from plays limit 5\"",
        f"psql {DEV} <<'SQL'\nselect count(*) as n from plays where note = 'drop table';\nSQL",
        "grep -rn 'drop table' pipeline/src/on_air/db/migrations/",
        "cat pipeline/src/on_air/db/migrations/*.sql",
        "python -c \"print('truncate plays')\"",
        "docker compose up -d db && docker compose ps && docker compose logs db",
        "docker compose exec db psql -U audio_scraper -c 'select count(*) from plays'",
    ],
)
def test_guard_allows_everyday_commands(command: str) -> None:
    assert guard_decision(command) == "allow"


def test_guard_blocks_nesting_too_deep_to_judge() -> None:
    assert guard_decision("eval " * 600 + "ls") == "deny"
    assert guard_decision("eval " * 21 + "ls") == "deny"
    assert guard_decision("eval " * 20 + "ls") == "allow"
    nested_bodies = "".join(f"do $a{level}$ " for level in range(30))
    assert guard_decision(f"psql {FIXTURES} -c '{nested_bodies}'") == "allow"
    assert guard_decision(f"psql {DEV} -c '{nested_bodies}'") == "deny"


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        ("ls -la", "allow"),
        ("git status", "allow"),
        ("psql -c 'select 1'", "deny"),
        ("docker compose ps", "deny"),
        ("bash -c 'ls'", "deny"),
        ("eval ls", "deny"),
    ],
)
def test_guard_fails_closed_only_near_the_database(
    monkeypatch: pytest.MonkeyPatch, command: str, decision: str
) -> None:
    def crash(*_args: object) -> str | None:
        raise RecursionError

    monkeypatch.setattr(GUARD, "denial", crash)
    assert guard_decision(command) == decision


LONG = 200_000


@pytest.mark.parametrize(
    ("command", "decision"),
    [
        (f"psql {DEV} -c \"select '{'a' * LONG}'\"", "allow"),
        (f'psql {DEV} -c "{"a" * LONG}.sqlx"', "allow"),
        (f'psql {DEV} -c "{"drop update alter table merge copy " * (LONG // 35)}"', "deny"),
        (f'psql {DEV} -c "{"E'\\\\' " * (LONG // 6)}"', "allow"),
        (f"psql {DEV} -c \"{'a ' * (LONG // 2)}'", "allow"),
        ("docker " + "-a b " * (LONG // 5) + "compose down", "allow"),
        ("docker compose " + "down " * (LONG // 5), "allow"),
        ("eval " * (LONG // 5) + "ls", "deny"),
        ("cat " + "<<A\nx\nA\n" * (LONG // 8), "allow"),
    ],
)
def test_guard_judges_long_commands_quickly(command: str, decision: str) -> None:
    started = time.monotonic()
    # Through the hook, so its own time limit is in play as it is for Claude Code.
    assert hook_decision(command) == decision
    # Loose for slow CI runners: the quadratic scans this guards against took minutes here.
    assert time.monotonic() - started < 15


@pytest.mark.parametrize(
    ("command", "decision"),
    [("ls", "allow"), (f'psql {DEV} -c "drop table plays"', "deny")],
)
def test_the_guard_hook_answers_claude_code(command: str, decision: str) -> None:
    assert hook_decision(command) == decision


def test_the_guard_hook_reads_files_from_the_folder_claude_code_names(sql_tree: Path) -> None:
    # Allowed only when read from sql_tree: from anywhere else the file is missing, so denied.
    assert hook_decision(f"psql {DEV} -c '\\i scripts/harmless.sql'", cwd=sql_tree) == "allow"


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
