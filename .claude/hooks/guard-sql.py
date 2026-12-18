#!/usr/bin/env python3
"""Blocks shell commands that would destroy data in the dev database.

Each psql run is judged on its own: a throwaway database (`audio_scraper_fixtures`, test and
scratch databases) is fine when that run names it; any other database, or none at all, counts
as the dev database, since that is what `psql` and the scripts reach by default.
"""

import json
import os
import re
import shlex
import sys
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path

THROWAWAY = re.compile(r"audio_scraper_fixtures|test_\w+|site_schema_\w+")
SQL_CLIENTS = {"psql", "pgcli"}
SHELLS = {"sh", "bash", "zsh", "dash", "ksh"}
SHORT_VALUE_OPTIONS = set("cdfFhLoPpRTUv")
LONG_VALUE_OPTIONS = {
    "command": "c",
    "dbname": "d",
    "file": "f",
    "field-separator": "F",
    "host": "h",
    "log-file": "L",
    "output": "o",
    "pset": "P",
    "port": "p",
    "record-separator": "R",
    "table-attr": "T",
    "username": "U",
    "set": "v",
    "variable": "v",
    "maintenance-db": "maintenance-db",
}
REDIRECTS = {"<", "<<", "<<<", ">", ">>", ">&", "<&", "&>", "&>>", ">|", "<>"}
PIPES = {"|", "|&"}
SHELL_PUNCTUATION = "();<>|&\n"
MAX_SQL_FILE_BYTES = 5_000_000
MAX_INCLUDE_DEPTH = 8

DROP_DATABASE = re.compile(r'\bdrop\s+database\s+(?:if\s+exists\s+)?"?([\w$]+)"?')
ALWAYS_DESTRUCTIVE = (
    re.compile(r"\bdrop\s+(?:table|schema|view|materialized\s+view|index|owned)\b"),
    re.compile(r"\bdrop\b.*\bcascade\b"),
    re.compile(r"\breassign\s+owned\b"),
    re.compile(r"\btruncate\b"),
    re.compile(r"\balter\s+table\b.*\bdrop\b"),
)
# `on conflict do update set` has no table name after `update`, so it is not matched.
NEEDS_WHERE = (
    re.compile(r"\bdelete\s+from\b"),
    re.compile(r"\bupdate\b\s*(?!set\b)\S+?.*?\bset\b"),
)
WHERE = re.compile(r"\bwhere\b")
DOLLAR_QUOTE = re.compile(r"\$(?:[A-Za-z_]\w*)?\$")
# A string literal right after these keywords is code the server runs: a DO block or function body.
BODY_KEYWORD = re.compile(r"\b(?:do|as|execute)\s*$", re.IGNORECASE)
# These run text that query results build, which no reading of the script can see.
RESULT_RUNNERS = {"gexec", "gset"}
# psql ends a backslash command's arguments at a newline or at `\\`, after which SQL resumes.
META_COMMAND = re.compile(r"\\(\w+|!)[ \t]*((?:[^\n\\]|\\(?!\\))*)")
HEREDOC = re.compile(r"(?<!<)<<(?!<)-?[ \t]*(['\"]?)(\w+)\1[^\n]*\n")
SQL_FILE_NAME = re.compile(r"[\w./~-]+\.sql\b")

DOCKER_PROGRAMS = {"docker", "docker-compose"}
DOCKER = r"\bdocker(?:\s+-\S+(?:\s+[^-\s]\S*)?)*\s+"
VOLUME_DESTROYERS = (
    re.compile(
        rf"(?:\bdocker-compose|{DOCKER}compose)\b.*\sdown\b.*\s(?:--volumes|-[a-z]*v[a-z]*)\b"
    ),
    re.compile(rf"{DOCKER}volume\s+(?:rm|remove)\b.*(?:db-data\b|[$`])"),
    re.compile(rf"{DOCKER}volume\s+prune\b"),
    re.compile(rf"{DOCKER}system\s+prune\b.*\s--volumes\b"),
)

SQL_REASON = (
    "Destructive SQL against the dev database (audio_scraper) is blocked. Fix data by fixing"
    " the pipeline and running `load` again; for a throwaway database (audio_scraper_fixtures,"
    " test_*), name it in the same psql command. Ask the user if this really has to run."
)
VOLUME_REASON = (
    "This would delete the Docker volume that holds the dev database (audio_scraper)."
    " Ask the user if this really has to run."
)


@dataclass
class Segment:
    """One simple command, with what its redirects feed it."""

    words: list[str] = field(default_factory=list)
    stdin: list[str] = field(default_factory=list)
    stdin_files: list[str] = field(default_factory=list)
    piped: bool = False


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


def shell_tokens(command: str) -> list[str] | None:
    lexer = shlex.shlex(command, posix=True, punctuation_chars=SHELL_PUNCTUATION)
    lexer.whitespace_split = True
    lexer.whitespace = " \t\r"
    try:
        return list(lexer)
    except ValueError:
        return None


def words(text: str) -> list[str]:
    try:
        return shlex.split(text)
    except ValueError:
        return text.split()


def parse_segments(tokens: list[str], heredocs: list[str]) -> list[Segment]:
    result = [Segment()]
    bodies = iter(heredocs)
    rest = iter(tokens)
    for item in rest:
        current = result[-1]
        if item in REDIRECTS:
            if current.words and current.words[-1].isdigit():
                current.words.pop()
            target = next(rest, "")
            if item == "<":
                current.stdin_files.append(target)
            elif item == "<<":
                current.stdin.append(next(bodies, ""))
            elif item == "<<<":
                current.stdin.append(target)
        elif all(char in SHELL_PUNCTUATION for char in item):
            result.append(Segment(piped=item in PIPES))
        else:
            current.words.append(item)
    return result


def database_name(value: str) -> str:
    if match := re.search(r"\bdbname\s*=\s*'?([^'\s]+)", value):
        return match[1]
    return value.rsplit("/", 1)[-1].split("?", 1)[0]


def is_throwaway(database: str) -> bool:
    return bool(THROWAWAY.fullmatch(database_name(database)))


def parse_options(args: list[str]) -> tuple[list[tuple[str, str]], list[str]]:
    """A psql-style command line as getopt reads it: (option, value) pairs and positionals."""
    options: list[tuple[str, str]] = []
    positionals: list[str] = []
    rest = iter(args)
    for arg in rest:
        if arg == "--":
            positionals.extend(rest)
        elif arg.startswith("--"):
            name, has_value, value = arg[2:].partition("=")
            if name in LONG_VALUE_OPTIONS:
                options.append((LONG_VALUE_OPTIONS[name], value if has_value else next(rest, "")))
        elif arg.startswith("-") and len(arg) > 1:
            for index, flag in enumerate(arg[1:], start=2):
                if flag in SHORT_VALUE_OPTIONS:
                    options.append((flag, arg[index:] or next(rest, "")))
                    break
        else:
            positionals.append(arg)
    return options, positionals


def read_file(path: Path) -> str:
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
    """Yields ("sql", blanked statement), ("body", code inside a literal) or a meta command."""
    buffer: list[str] = []
    i = 0
    while i < len(sql):
        char = sql[i]
        if char == "'":
            end = quoted_end(sql, i)
            if BODY_KEYWORD.search("".join(buffer[-40:])):
                yield "body", sql[i + 1 : end - 1].replace("''", "'")
            buffer.append("''")
            i = end
        elif sql.startswith("--", i):
            newline = sql.find("\n", i)
            i = len(sql) if newline == -1 else newline
        elif sql.startswith("/*", i):
            close = sql.find("*/", i + 2)
            buffer.append(" ")
            i = len(sql) if close == -1 else close + 2
        elif char == "$" and (dollar := DOLLAR_QUOTE.match(sql, i)):
            close = sql.find(dollar[0], dollar.end())
            yield "body", sql[dollar.end() : len(sql) if close == -1 else close]
            buffer.append("''")
            i = len(sql) if close == -1 else close + len(dollar[0])
        elif char == ";":
            yield "sql", "".join(buffer)
            buffer = []
            i += 1
        elif char == "\\" and (meta := META_COMMAND.match(sql, i)):
            yield "sql", "".join(buffer)
            buffer = []
            yield meta[1], meta[2]
            i = meta.end()
        else:
            buffer.append(char)
            i += 1
    yield "sql", "".join(buffer)


def all_throwaway(databases: list[str]) -> bool:
    return bool(databases) and all(map(is_throwaway, databases))


def statement_destroys(statement: str, databases: list[str]) -> bool:
    statement = " ".join(statement.lower().split())
    if dropped := DROP_DATABASE.search(statement):
        return not is_throwaway(dropped[1])
    destructive = any(pattern.search(statement) for pattern in ALWAYS_DESTRUCTIVE) or (
        any(pattern.search(statement) for pattern in NEEDS_WHERE) and not WHERE.search(statement)
    )
    return destructive and not all_throwaway(databases)


@dataclass
class Session:
    """One psql run: the databases it is connected to, which `\\c` changes as the script runs."""

    databases: list[str]
    cwd: Path
    depth: int = 0

    def destroys(self, sql: str, script_dir: Path | None = None) -> bool:
        return any(self.part_destroys(kind, value, script_dir) for kind, value in split_sql(sql))

    def part_destroys(self, kind: str, value: str, script_dir: Path | None) -> bool:
        if kind in {"sql", "body"}:
            return self.code_destroys(kind, value)
        if kind in RESULT_RUNNERS:
            return not all_throwaway(self.databases)
        if kind == "set":
            return self.code_destroys("body", " ".join(words(value)[1:]))
        if kind in {"c", "connect"}:
            arguments = words(value)
            if arguments and arguments[0] != "-":
                self.databases = [arguments[0]]
            return False
        if kind in {"i", "include", "ir", "include_relative"}:
            return self.includes_destroy(kind, value, script_dir)
        return kind == "!" and denial(value, self.cwd) is not None

    def code_destroys(self, kind: str, code: str) -> bool:
        if kind == "sql":
            return statement_destroys(code, self.databases)
        return any(
            self.code_destroys(*part) for part in split_sql(code) if part[0] in {"sql", "body"}
        )

    def includes_destroy(self, kind: str, value: str, script_dir: Path | None) -> bool:
        arguments = words(value)
        if not arguments:
            return False
        if self.depth >= MAX_INCLUDE_DEPTH:
            return True
        relative = kind in {"ir", "include_relative"} and script_dir is not None
        path = (script_dir if relative else self.cwd) / arguments[0]
        self.depth += 1
        try:
            return self.destroys(read_file(path), path.parent)
        finally:
            self.depth -= 1


def stdin_texts(segment: Segment, cwd: Path) -> list[str]:
    files = [read_file(cwd / name) for name in segment.stdin_files]
    return segment.stdin + files


def piped_texts(upstream: list[Segment], cwd: Path) -> list[str]:
    """What earlier commands in a pipeline might print into psql, judged generously."""
    texts: list[str] = []
    for segment in upstream:
        texts += [*segment.words, " ".join(segment.words), *stdin_texts(segment, cwd)]
        texts += [read_file(cwd / word) for word in segment.words if word.endswith(".sql")]
    return texts


def client_destroys(segment: Segment, index: int, upstream: list[Segment], cwd: Path) -> bool:
    options, positionals = parse_options(segment.words[index + 1 :])
    named = [value for flag, value in options if flag == "d"] + positionals[:1]
    environment = [
        word.removeprefix("PGDATABASE=")
        for word in segment.words[:index]
        if word.startswith("PGDATABASE=")
    ]
    session = Session(named or environment, cwd)
    for flag, value in options:
        if flag == "c":
            substituted = [read_file(cwd / name) for name in SQL_FILE_NAME.findall(value)]
            if any(session.destroys(text) for text in [value, *substituted]):
                return True
        elif flag == "v":
            if session.code_destroys("body", value.partition("=")[2]):
                return True
        elif flag == "f" and value != "-":
            path = cwd / value
            if session.destroys(read_file(path), path.parent):
                return True
    stdin = stdin_texts(segment, cwd) + piped_texts(upstream, cwd)
    return any(session.destroys(text) for text in stdin)


def drops_dev_database(args: list[str]) -> bool:
    options, positionals = parse_options(args)
    dropped = [value for flag, value in options if flag == "d"] + positionals
    return not dropped or not all(map(is_throwaway, dropped))


def shell_command(args: list[str]) -> str | None:
    """The command string a shell runs with `-c`, if it is given one."""
    has_command_flag = False
    for arg in args:
        if arg.startswith("-") and not arg.startswith("--"):
            has_command_flag = has_command_flag or "c" in arg[1:]
        elif not arg.startswith("-"):
            return arg if has_command_flag else None
    return None


def segment_denial(segment: Segment, upstream: list[Segment], cwd: Path) -> str | None:
    for index, word in enumerate(segment.words):
        program = Path(word).name
        args = segment.words[index + 1 :]
        if program == "dropdb":
            return SQL_REASON if drops_dev_database(args) else None
        if program in SQL_CLIENTS:
            return SQL_REASON if client_destroys(segment, index, upstream, cwd) else None
        if program in SHELLS:
            if (inner := shell_command(args)) is not None:
                return denial(inner, cwd)
            scripts = stdin_texts(segment, cwd) + piped_texts(upstream, cwd)
            if reason := next(filter(None, (denial(script, cwd) for script in scripts)), None):
                return reason
        if program == "eval":
            return denial(" ".join(args), cwd)
    return None


def mentions_sql_client(command: str) -> bool:
    return any(
        Path(word).name in SQL_CLIENTS | {"dropdb"} for word in re.split(r"[\s;|&()'\"]+", command)
    )


def destroys_volume(words: list[str]) -> bool:
    """Only a docker word itself, so a quoted message or echo that names one passes."""
    for index, word in enumerate(words):
        if (program := Path(word).name) in DOCKER_PROGRAMS:
            command = " ".join([program, *words[index + 1 :]])
            if any(pattern.match(command) for pattern in VOLUME_DESTROYERS):
                return True
    return False


def denial(command: str, cwd: Path) -> str | None:
    shell, heredocs = split_heredocs(command)
    tokens = shell_tokens(shell)
    if tokens is None:
        if any(pattern.search(command) for pattern in VOLUME_DESTROYERS):
            return VOLUME_REASON
        unreadable = mentions_sql_client(command) and Session([], cwd).destroys(command)
        return SQL_REASON if unreadable else None

    parts = parse_segments(tokens, heredocs)
    if any(destroys_volume(part.words) for part in parts):
        return VOLUME_REASON

    # A `<<` inside quotes takes a body the shell never feeds anyone, so judge such bodies as dev.
    orphaned = tokens.count("<<") != len(heredocs) and mentions_sql_client(shell)
    if orphaned and any(Session([], cwd).destroys(body) for body in heredocs):
        return SQL_REASON

    pipeline: list[Segment] = []
    for part in parts:
        pipeline = [*pipeline, part] if part.piped else [part]
        if reason := segment_denial(part, pipeline[:-1], cwd):
            return reason
    return None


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
