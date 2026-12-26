import os
from collections.abc import Generator, Iterator
from contextlib import contextmanager
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo

from on_air.config import LOCAL_DATABASE_URL
from on_air.db.migrate import migrate


@pytest.fixture(scope="session")
def server_url() -> str:
    url = os.environ.get("AUDIO_SCRAPER_TEST_DATABASE_URL", LOCAL_DATABASE_URL)
    try:
        psycopg.connect(url, connect_timeout=2).close()
    except psycopg.OperationalError:
        if os.environ.get("CI"):
            raise
        pytest.skip("Postgres is not running; start it with `docker compose up -d db`")
    return url


@contextmanager
def scratch_database(server_url: str, template: str | None = None) -> Generator[str]:
    name = f"test_{uuid4().hex[:12]}"
    create = sql.SQL("create database {}").format(sql.Identifier(name))
    if template is not None:
        create += sql.SQL(" template {}").format(sql.Identifier(template))
    with psycopg.connect(server_url, autocommit=True) as admin:
        admin.execute(create)
    try:
        yield name
    finally:
        with psycopg.connect(server_url, autocommit=True) as admin:
            admin.execute(sql.SQL("drop database {} with (force)").format(sql.Identifier(name)))


@pytest.fixture
def database_url(server_url: str) -> Iterator[str]:
    """An empty database, not migrated."""
    with scratch_database(server_url) as name:
        yield make_conninfo(server_url, dbname=name)


@pytest.fixture(scope="session")
def migrated_template(server_url: str) -> Iterator[str]:
    """Migrated once per test process; each test copies it, far faster than migrating."""
    with scratch_database(server_url) as name:
        with psycopg.connect(make_conninfo(server_url, dbname=name), autocommit=True) as conn:
            migrate(conn)
        yield name


@pytest.fixture
def migrated_url(server_url: str, migrated_template: str) -> Iterator[str]:
    with scratch_database(server_url, template=migrated_template) as name:
        yield make_conninfo(server_url, dbname=name)


@pytest.fixture
def conn(migrated_url: str) -> Iterator[psycopg.Connection]:
    with psycopg.connect(migrated_url, autocommit=True) as connection:
        yield connection
