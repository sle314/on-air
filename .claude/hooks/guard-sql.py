#!/usr/bin/env python3
"""Blocks shell commands that would destroy data in the dev database.

Throwaway databases (`audio_scraper_fixtures`, test and scratch databases) are fine when the
command names them; any other database, or none at all, counts as the dev database, since
that is what `psql` and the scripts reach by default.
"""

import json
import os
import re
import shlex
import sys
from collections.abc import Iterator
from pathlib import Path

THROWAWAY = re.compile(r"audio_scraper_fixtures|test_\w+|site_schema_\w+")
SQL_CLIENTS = {"psql", "pgcli"}
VALUE_OPTIONS = {
    "-c",
    "--command",
    "-h",
    "--host",
    "-p",
    "--port",
    "-U",
    "--username",
    "-v",
    "--set",
    "--variable",
    "-o",
    "--output",
    "-L",
    "--log-file",
    "-T",
    "--table-attr",
    "-F",
    "--field-separator",
    "-R",
    "--record-separator",
    "-P",
    "--pset",
    "--maintenance-db",
}
SHELL_OPERATOR = re.compile(r"[();<>|&]+")
MAX_SQL_FILE_BYTES = 5_000_000

DROP_DATABASE = re.compile(r'\bdrop\s+database\s+(?:if\s+exists\s+)?"?([\w$]+)"?')
ALWAYS_DESTRUCTIVE = (
    re.compile(r"\bdrop\s+(?:table|schema|view|materialized\s+view)\b"),
    re.compile(r"\btruncate\b"),
    re.compile(r"\balter\s+table\b.*\bdrop\b"),
)
# `on conflict do update set` has no table name after `update`, so it is not matched.
NEEDS_WHERE = (
    re.compile(r"\bdelete\s+from\b"),
    re.compile(r"\bupdate\s+(?!set\b)\S+.*?\bset\b"),
)
WHERE = re.compile(r"\bwhere\b")
DOLLAR_QUOTE = re.compile(r"\$(?:[A-Za-z_]\w*)?\$")
META_COMMAND = re.compile(r"\\(\w+)[ \t]*([^\n]*)")
HEREDOC = re.compile(r"<<-?[ \t]*(['\"]?)(\w+)\1[^\n]*\n")

VOLUME_DESTROYERS = (
    re.compile(r"\bdocker(?:-compose|\s+compose)\b.*\sdown\b.*\s(?:--volumes|-[a-z]*v[a-z]*)\b"),
    re.compile(r"\bdocker\s+volume\s+(?:rm|remove)\b.*db-data\b"),
    re.compile(r"\bdocker\s+volume\s+prune\b"),
    re.compile(r"\bdocker\s+system\s+prune\b.*\s--volumes\b"),
)

SQL_REASON = (
    "Destructive SQL against the dev database (audio_scraper) is blocked. Fix data by fixing"
    " the pipeline and running `load` again; for a throwaway database (audio_scraper_fixtures,"
    " test_*), name it in the command. Ask the user if this really has to run."
)
VOLUME_REASON = (
    "This would delete the Docker volume that holds the dev database (audio_scraper)."
    " Ask the user if this really has to run."
)


def split_heredocs(command: str) -> tuple[str, list[str]]:
    """The command without its heredoc bodies, and the bodies."""
    bodies: list[str] = []
    rest: list[str] = []
    pos = 0
    while match := HEREDOC.search(command, pos):
        terminator = re.compile(rf"^[ \t]*{re.escape(match[2])}[ \t]*$", re.MULTILINE)
        end = terminator.search(command, match.end())
        body_end = end.start() if end else len(command)
        rest.append(command[pos : match.end()])
        bodies.append(command[match.end() : body_end])
        pos = end.end() if end else len(command)
    rest.append(command[pos:])
    return "".join(rest), bodies


def tokenize(command: str) -> list[str]:
    lexer = shlex.shlex(command, posix=True, punctuation_chars=True)
    lexer.whitespace_split = True
    try:
        return list(lexer)
    except ValueError:
        return [*command.split(), command]


def segments(tokens: list[str]) -> list[list[str]]:
    result: list[list[str]] = [[]]
    for token in tokens:
        if SHELL_OPERATOR.fullmatch(token):
            result.append([])
        else:
            result[-1].append(token)
    return result


def database_name(value: str) -> str:
    if match := re.search(r"\bdbname\s*=\s*'?([^'\s]+)", value):
        return match[1]
    return value.rsplit("/", 1)[-1].split("?", 1)[0]


def is_throwaway(database: str) -> bool:
    return bool(THROWAWAY.fullmatch(database_name(database)))


def client_arguments(args: list[str], *, every_positional: bool) -> tuple[list[str], list[str]]:
    """The databases and SQL files a psql-style command line names."""
    databases: list[str] = []
    files: list[str] = []
    positionals: list[str] = []
    rest = iter(args)
    for arg in rest:
        if arg in {"-d", "--dbname"}:
            databases.append(next(rest, ""))
        elif arg in {"-f", "--file"}:
            files.append(next(rest, ""))
        elif arg.startswith("--dbname="):
            databases.append(arg.removeprefix("--dbname="))
        elif arg.startswith("--file="):
            files.append(arg.removeprefix("--file="))
        elif arg.startswith("-d") and not arg.startswith("--"):
            databases.append(arg[2:])
        elif arg.startswith("-f") and not arg.startswith("--"):
            files.append(arg[2:])
        elif arg in VALUE_OPTIONS:
            next(rest, None)
        elif not arg.startswith("-"):
            positionals.append(arg)
    return databases + (positionals if every_positional else positionals[:1]), files


def read_sql_file(name: str, cwd: Path) -> str:
    path = cwd / name
    try:
        if path.is_file() and path.stat().st_size <= MAX_SQL_FILE_BYTES:
            return path.read_text(errors="replace")
    except OSError:
        pass
    return ""


def quoted_end(sql: str, start: int) -> int:
    """Index just past the single-quoted string opening at `start`."""
    i = start + 1
    while (close := sql.find("'", i)) != -1:
        if sql.startswith("''", close):
            i = close + 2
        else:
            return close + 1
    return len(sql)


def split_sql(sql: str) -> Iterator[tuple[str, str]]:
    """Yields ("sql", statement) with literals and comments blanked, or ("connect", database)."""
    buffer: list[str] = []
    i = 0
    while i < len(sql):
        char = sql[i]
        if char == "'":
            buffer.append("''")
            i = quoted_end(sql, i)
        elif sql.startswith("--", i):
            newline = sql.find("\n", i)
            i = len(sql) if newline == -1 else newline
        elif sql.startswith("/*", i):
            close = sql.find("*/", i + 2)
            buffer.append(" ")
            i = len(sql) if close == -1 else close + 2
        elif char == "$" and (dollar := DOLLAR_QUOTE.match(sql, i)):
            close = sql.find(dollar[0], dollar.end())
            buffer.append("''")
            i = len(sql) if close == -1 else close + len(dollar[0])
        elif char == ";":
            yield "sql", "".join(buffer)
            buffer = []
            i += 1
        elif char == "\\" and (meta := META_COMMAND.match(sql, i)):
            yield "sql", "".join(buffer)
            buffer = []
            arguments = tokenize(meta[2])
            if meta[1] in {"c", "connect"} and arguments:
                yield "connect", arguments[0]
            i = meta.end()
        else:
            buffer.append(char)
            i += 1
    yield "sql", "".join(buffer)


def destroys_data(sql: str, databases: list[str]) -> bool:
    for kind, value in split_sql(sql):
        if kind == "connect":
            databases = [value]
            continue
        statement = " ".join(value.lower().split())
        if dropped := DROP_DATABASE.search(statement):
            if not is_throwaway(dropped[1]):
                return True
            continue
        destructive = any(pattern.search(statement) for pattern in ALWAYS_DESTRUCTIVE) or (
            any(pattern.search(statement) for pattern in NEEDS_WHERE)
            and not WHERE.search(statement)
        )
        if destructive and not (databases and all(map(is_throwaway, databases))):
            return True
    return False


def denial(command: str, cwd: Path) -> str | None:
    shell, heredocs = split_heredocs(command)
    tokens = tokenize(shell)
    parts = segments(tokens)
    if any(pattern.search(" ".join(part)) for part in parts for pattern in VOLUME_DESTROYERS):
        return VOLUME_REASON

    databases = [
        token.removeprefix("PGDATABASE=") for token in tokens if token.startswith("PGDATABASE=")
    ]
    sql_files = [token for token in tokens if token.endswith(".sql") and not token.startswith("-")]
    runs_sql = False
    for part in parts:
        for index, word in enumerate(part):
            program = Path(word).name
            if program == "dropdb":
                dropped, _ = client_arguments(part[index + 1 :], every_positional=True)
                if not dropped or not all(map(is_throwaway, dropped)):
                    return SQL_REASON
            elif program in SQL_CLIENTS:
                runs_sql = True
                named, files = client_arguments(part[index + 1 :], every_positional=False)
                databases += named
                sql_files += files
    if not runs_sql:
        return None

    texts = tokens + heredocs + [read_sql_file(name, cwd) for name in sql_files]
    return SQL_REASON if any(destroys_data(text, databases) for text in texts) else None


def main() -> None:
    payload = json.load(sys.stdin)
    command = payload.get("tool_input", {}).get("command", "")
    cwd = Path(payload.get("cwd") or os.environ.get("CLAUDE_PROJECT_DIR") or Path.cwd())
    if reason := denial(command, cwd):
        decision = {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": reason,
        }
        sys.stdout.write(json.dumps({"hookSpecificOutput": decision}))


if __name__ == "__main__":
    main()
