from collections.abc import Iterator
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo
from tests.factories import rows
from typer.testing import CliRunner

from on_air.cli import app
from on_air.db.login import READER_GROUP

OWNERS = """
select distinct owner::regrole::text from (
    select relowner as owner from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'S', 'i')
    union all
    select proowner from pg_proc where pronamespace = 'public'::regnamespace
) objects
"""
ADMIN_POWERS = (
    "select rolsuper or rolcreaterole or rolcreatedb from pg_roles where rolname = current_user"
)


@pytest.fixture
def login_name(database_url: str) -> Iterator[str]:
    name = f"test_login_{uuid4().hex[:8]}"
    yield name
    with psycopg.connect(database_url, autocommit=True) as admin:
        exists = admin.execute("select from pg_roles where rolname = %s", (name,)).fetchone()
        if exists:
            admin.execute(sql.SQL("drop owned by {}").format(sql.Identifier(name)))
            admin.execute(sql.SQL("drop role {}").format(sql.Identifier(name)))


def run_pipeline_login(
    monkeypatch: pytest.MonkeyPatch, admin_url: str, login_url: str
) -> tuple[int, str]:
    monkeypatch.setenv("AUDIO_SCRAPER_ADMIN_DATABASE_URL", admin_url)
    monkeypatch.setenv("AUDIO_SCRAPER_DATABASE_URL", login_url)
    result = CliRunner().invoke(app, ["pipeline-login"])
    return result.exit_code, result.output


def test_the_pipeline_login_owns_the_schema_and_nothing_more(
    database_url: str, login_name: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    login_url = make_conninfo(database_url, user=login_name, password=uuid4().hex)
    code, output = run_pipeline_login(monkeypatch, database_url, login_url)
    assert code == 0, output

    with psycopg.connect(login_url, autocommit=True) as login:
        assert rows(login, OWNERS) == [(login_name,)]
        login.execute("create table later (id int)")
        for table in ("events", "radio_plays", "radio_series", "plays", "event_songs", "later"):
            assert rows(
                login, f"select has_table_privilege('{READER_GROUP}', '{table}', 'select')"
            ) == [(True,)]
        assert rows(login, ADMIN_POWERS) == [(False,)]
    migrated = CliRunner().invoke(app, ["migrate"])
    assert migrated.exit_code == 0, migrated.output
    assert "No migrations to apply." in migrated.output

    new_url = make_conninfo(login_url, password=uuid4().hex)
    code, output = run_pipeline_login(monkeypatch, database_url, new_url)
    assert code == 0, output
    psycopg.connect(new_url).close()


def test_the_pipeline_login_is_never_the_admin_or_a_powerful_role(
    database_url: str, login_name: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    code, output = run_pipeline_login(monkeypatch, database_url, database_url)
    assert code == 1
    assert "must not use the admin login" in output

    with psycopg.connect(database_url, autocommit=True) as admin:
        admin.execute(sql.SQL("create role {} createrole").format(sql.Identifier(login_name)))
    login_url = make_conninfo(database_url, user=login_name, password=uuid4().hex)
    code, output = run_pipeline_login(monkeypatch, database_url, login_url)
    assert code == 1
    assert "has admin powers" in output


def test_the_pipeline_login_is_never_made_from_another_databases_address(
    database_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AUDIO_SCRAPER_ADMIN_DATABASE_URL", database_url)
    monkeypatch.delenv("AUDIO_SCRAPER_DATABASE_URL", raising=False)
    result = CliRunner().invoke(app, ["pipeline-login"])
    assert result.exit_code == 1
    assert "must name the admin's server and database" in result.output
