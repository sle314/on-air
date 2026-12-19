import base64
import hashlib
import hmac
import secrets

from psycopg import Connection, Error, sql
from psycopg.conninfo import conninfo_to_dict

READER_GROUP = "audio_scraper_reader"
SCRAM_ITERATIONS = 4096
# Neon hashes passwords itself and refuses a ready-made verifier.
PLAINTEXT_ONLY = "only supports being given plaintext passwords"

POWERS = """
select rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls
from pg_roles where rolname = %s
"""

# Indexes, and sequences behind identity columns, follow their table.
OWNED = """
select format('alter %%s %%s owner to %%I', kind, name, %s::text)
from (
    select case c.relkind when 'v' then 'view' when 'm' then 'materialized view'
                          when 'S' then 'sequence' else 'table' end as kind,
           c.oid::regclass::text as name, c.relowner as owner
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S')
      and not (c.relkind = 'S' and exists (
          select from pg_depend d
          where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype in ('a', 'i')))
    union all
    select 'function', p.oid::regprocedure::text, p.proowner
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
    union all
    select 'type', t.oid::regtype::text, t.typowner
    from pg_type t
    where t.typnamespace = 'public'::regnamespace and t.typtype in ('e', 'd')
) objects
where owner = current_user::regrole
"""


class UnsafeLoginError(Exception):
    """The pipeline's login would be the admin itself, or more than it needs to be."""


class NoCredentialsError(UnsafeLoginError):
    def __init__(self) -> None:
        super().__init__("the pipeline's address needs a user and a password")


class AdminLoginError(UnsafeLoginError):
    def __init__(self) -> None:
        super().__init__("the pipeline's address must not use the admin login")


class OtherDatabaseError(UnsafeLoginError):
    def __init__(self) -> None:
        super().__init__(
            "the pipeline's address must name the admin's server and database; is"
            " AUDIO_SCRAPER_DATABASE_URL set?"
        )


class PowerfulLoginError(UnsafeLoginError):
    def __init__(self, user: str) -> None:
        super().__init__(f"role {user} has admin powers; use another name")


def scram_verifier(password: str, salt: bytes | None = None) -> str:
    """The SCRAM-SHA-256 verifier Postgres would store, so the password itself never reaches
    the server, its statement log or pg_stat_activity."""
    salt = salt or secrets.token_bytes(16)
    salted = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, SCRAM_ITERATIONS)
    client_key = hmac.digest(salted, b"Client Key", "sha256")
    stored_key = base64.b64encode(hashlib.sha256(client_key).digest()).decode()
    server_key = base64.b64encode(hmac.digest(salted, b"Server Key", "sha256")).decode()
    encoded_salt = base64.b64encode(salt).decode()
    return f"SCRAM-SHA-256${SCRAM_ITERATIONS}:{encoded_salt}${stored_key}:{server_key}"


def hand_over_schema(admin: Connection, login_url: str) -> str:
    """Make the login in `login_url`, or reset its password, and give it the schema: it then
    owns every table, view and function, and can migrate and load without the admin login.
    Returns the login's name."""
    login = conninfo_to_dict(login_url)
    user, password = login.get("user"), login.get("password")
    if not isinstance(user, str) or not isinstance(password, str):
        raise NoCredentialsError
    # An unset address falls back to the local one, whose public password must never reach
    # another server.
    target = (login.get("host"), str(login.get("port") or 5432), login.get("dbname"))
    if target != (admin.info.host, str(admin.info.port), admin.info.dbname):
        raise OtherDatabaseError
    if user == admin.info.user:
        raise AdminLoginError
    name = sql.Identifier(user)
    found = admin.execute(POWERS, (user,)).fetchone()
    if found and found[0]:
        raise PowerfulLoginError(user)
    # Outside the transaction below: Neon judges a password only once it is committed.
    _set_password(admin, name, password, exists=found is not None)
    with admin.transaction():
        # Since Postgres 16 an admin may hand an object only to a role it can act as.
        admin.execute(sql.SQL("grant {} to current_user").format(name))
        admin.execute(sql.SQL("grant usage, create on schema public to {}").format(name))
        for (statement,) in admin.execute(OWNED, (user,)).fetchall():
            admin.execute(statement)
        admin.execute(
            sql.SQL(
                "alter default privileges for role {} in schema public grant select on tables to {}"
            ).format(name, sql.Identifier(READER_GROUP))
        )
    return user


def _set_password(admin: Connection, name: sql.Identifier, password: str, *, exists: bool) -> None:
    verb = sql.SQL("alter" if exists else "create")
    statement = sql.SQL("{} role {} login password {}")
    try:
        admin.execute(statement.format(verb, name, scram_verifier(password)))
    except Error as error:
        if PLAINTEXT_ONLY not in str(error):
            raise
        admin.execute(statement.format(verb, name, password))
