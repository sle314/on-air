#!/usr/bin/env python3
"""Blocks shell commands that would destroy data in the dev database.

Each psql run is judged on its own: a throwaway database (`audio_scraper_fixtures`, test and
scratch databases) is fine when that run names it; any other database, or none at all, counts
as the dev database, since that is what `psql` and the scripts reach by default.
"""

# The hook may run on an older system Python, where a type like `str | None` fails at import
# and the guard would let everything through.
from __future__ import annotations

import json
import os
import re
import shlex
import signal
import sys
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from types import FrameType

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
MAX_NESTING = 20
TIME_LIMIT_SECONDS = 20

DROP_DATABASE = re.compile(r'\bdrop\s+database\s+(?:if\s+exists\s+)?"?([\w$]+)"?')
ALWAYS_DESTRUCTIVE = re.compile(
    r"\bdrop\s+(?:table|schema|view|materialized\s+view|index|owned|trigger|function|procedure"
    r"|routine|rule|policy)\b|\breassign\s+owned\b|\btruncate\b"
)
# Pairs rather than `first.*then`, which backtracks quadratically on long statements.
DESTRUCTIVE_SEQUENCES = tuple(
    (re.compile(first), re.compile(then))
    for first, then in (
        (r"\bdrop\b", r"\bcascade\b"),
        (r"\balter\s+table\b", r"\b(?:drop|disable\s+trigger)\b"),
        (r"\bmerge\b", r"\bthen\s+delete\b"),
        (r"\bcopy\b", r"\bprogram\b"),
    )
)
DELETE = re.compile(r"\bdelete\s+from\b")
# `on conflict do update set` has no table name after `update`, so it is not matched.
UPDATE = re.compile(r"\bupdate\b\s*(?!set\b)\S")
SET = re.compile(r"\bset\b")
WHERE = re.compile(r"\bwhere\b")
PROGRAM = re.compile(r"\bprogram\b", re.IGNORECASE)
DOLLAR_QUOTE = re.compile(r"\$(?:[A-Za-z_]\w*)?\$")
STANDARD_STRING = re.compile(r"'(?:[^']+|'')*'?")
ESCAPE_STRING = re.compile(r"'(?:[^'\\]+|''|\\.)*'?", re.DOTALL)
ESCAPE_PREFIX = re.compile(r"(?:^|[^\w$])e$", re.IGNORECASE)
STRING_ESCAPE = re.compile(r"''|\\(.)", re.DOTALL)
# A string literal right after these keywords is code the server runs: a DO block or function body.
BODY_KEYWORD = re.compile(
    r"\b(?:do(?:\s+language\s+(?:\w+|\"[^\"]*\"))?|as|execute)\s*e?$", re.IGNORECASE
)
# These run text that query results build, which no reading of the script can see.
RESULT_RUNNERS = {"gexec", "gset"}
OUTPUT_COMMANDS = {"o", "out", "g", "gx", "w", "write"}
# psql ends a backslash command's arguments at a newline or at `\\`, after which SQL resumes.
META_COMMAND = re.compile(r"\\(\w+|!)[ \t]*((?:[^\n\\]|\\(?!\\))*)")
HEREDOC = re.compile(r"(?<!<)<<(?!<)-?[ \t]*(['\"]?)(\w+)\1[^\n]*\n")
PATH_WORD = re.compile(r"[\w./~-]+")
SQL_SUFFIX = re.compile(r"\.sql\b")

DOCKER_PROGRAMS = {"docker", "docker-compose"}
DOCKER_GROUPS = {"compose", "volume", "system"}
DOWN_VOLUMES_FLAG = re.compile(r"(?:--volumes|-[a-z]*v[a-z]*)\b")
REMOVES = {"rm", "remove"}
WORD_BREAKS = re.compile(r"[\s;|&()'\"`]+")
FAIL_CLOSED_PROGRAMS = (
    SQL_CLIENTS | SHELLS | DOCKER_PROGRAMS | {"dropdb", "pg_restore", "eval", "xargs"}
)

SQL_REASON = (
    "Destructive SQL against the dev database (audio_scraper) is blocked. Fix data by fixing"
    " the pipeline and running `load` again; for a throwaway database (audio_scraper_fixtures,"
    " test_*), name it in the same psql command. Ask the user if this really has to run."
)
UNJUDGED_REASON = (
    "The SQL guard could not judge this command (too deeply nested, too slow, or a guard bug),"
    " so it is blocked. Simplify the command, or ask the user to run it."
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


def unreadable(path: Path) -> bool:
    return not path.is_file()


def read_file(path: Path) -> str:
    try:
        if path.is_file() and path.stat().st_size <= MAX_SQL_FILE_BYTES:
            return path.read_text(errors="replace")
    except OSError:
        pass
    return ""


def is_escape_string(buffer: list[str]) -> bool:
    """Whether the quote about to open follows a lone `E`, as in `E'it\\'s'`."""
    return bool(ESCAPE_PREFIX.search("".join(buffer[-2:])))


def string_value(literal: str, *, escapes: bool) -> str:
    inner = literal[1:-1] if len(literal) > 1 and literal.endswith("'") else literal[1:]
    if escapes:
        return STRING_ESCAPE.sub(lambda match: match[1] or "'", inner)
    return inner.replace("''", "'")


def split_sql(sql: str, *, backslash_strings: bool = False) -> Iterator[tuple[str, str]]:
    """Yields ("sql", blanked statement), ("body", code inside a literal) or a meta command.

    `backslash_strings` reads every literal as an E-string, as the server does when
    standard_conforming_strings is off.
    """
    buffer: list[str] = []
    i = 0
    while i < len(sql):
        char = sql[i]
        if char == "'":
            escapes = backslash_strings or is_escape_string(buffer)
            literal = (ESCAPE_STRING if escapes else STANDARD_STRING).match(sql, i)
            end = literal.end() if literal else len(sql)
            if BODY_KEYWORD.search("".join(buffer[-40:])):
                yield "body", string_value(sql[i:end], escapes=escapes)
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


def follows(statement: str, first: re.Pattern[str], then: re.Pattern[str]) -> bool:
    return bool((match := first.search(statement)) and then.search(statement, match.end()))


def statement_destroys(statement: str, databases: list[str]) -> bool:
    statement = " ".join(statement.lower().split())
    if dropped := DROP_DATABASE.search(statement):
        return not is_throwaway(dropped[1])
    unfiltered = bool(DELETE.search(statement) or follows(statement, UPDATE, SET))
    destructive = (
        bool(ALWAYS_DESTRUCTIVE.search(statement))
        or any(follows(statement, first, then) for first, then in DESTRUCTIVE_SEQUENCES)
        or (unfiltered and not WHERE.search(statement))
    )
    return destructive and not all_throwaway(databases)


@dataclass
class Session:
    """One psql run: the databases it is connected to, which `\\c` changes as the script runs."""

    databases: list[str]
    cwd: Path
    nesting: int = 0
    backslash_strings: bool = False
    depth: int = 0

    def destroys(self, sql: str, script_dir: Path | None = None) -> bool:
        self.backslash_strings = self.backslash_strings or turns_off_conforming_strings(sql)
        return any(
            self.part_destroys(kind, value, script_dir)
            for kind, value in split_sql(sql, backslash_strings=self.backslash_strings)
        )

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
        return self.meta_destroys(kind, value, script_dir)

    def meta_destroys(self, kind: str, value: str, script_dir: Path | None) -> bool:
        if kind in {"i", "include", "ir", "include_relative"}:
            return self.includes_destroy(kind, value, script_dir)
        if kind in OUTPUT_COMMANDS:
            return self.pipe_destroys(value)
        if kind == "copy":
            return bool(PROGRAM.search(value)) and not all_throwaway(self.databases)
        return kind == "!" and denial(value, self.cwd, self.nesting + 1) is not None

    def pipe_destroys(self, target: str) -> bool:
        """Output piped to a shell command, which runs whatever the queries print."""
        if not target.lstrip().startswith("|"):
            return False
        return not all_throwaway(self.databases) or mentions(target, FAIL_CLOSED_PROGRAMS)

    def code_destroys(self, kind: str, code: str, depth: int = 0) -> bool:
        if kind == "sql":
            return statement_destroys(code, self.databases)
        if depth >= MAX_NESTING:
            return not all_throwaway(self.databases)
        parts = split_sql(code, backslash_strings=self.backslash_strings)
        return any(
            self.code_destroys(part_kind, value, depth + 1)
            for part_kind, value in parts
            if part_kind in {"sql", "body"}
        )

    def includes_destroy(self, kind: str, value: str, script_dir: Path | None) -> bool:
        arguments = words(value)
        if not arguments:
            return False
        if self.depth >= MAX_INCLUDE_DEPTH:
            return True
        relative = kind in {"ir", "include_relative"} and script_dir is not None
        path = (script_dir if relative else self.cwd) / arguments[0]
        if unreadable(path) and not all_throwaway(self.databases):
            return True
        self.depth += 1
        try:
            return self.destroys(read_file(path), path.parent)
        finally:
            self.depth -= 1


def turns_off_conforming_strings(text: str) -> bool:
    return "standard_conforming_strings" in text.lower()


def sql_file_name(word: str) -> str | None:
    endings = [match.end() for match in SQL_SUFFIX.finditer(word)] if ".sql" in word else []
    return word[: endings[-1]] if endings else None


def sql_file_names(text: str) -> list[str]:
    """Words ending in `.sql`, found without a regex that backtracks over long words."""
    return list(filter(None, map(sql_file_name, PATH_WORD.findall(text))))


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


def client_destroys(
    segment: Segment, index: int, upstream: list[Segment], cwd: Path, nesting: int
) -> bool:
    options, positionals = parse_options(segment.words[index + 1 :])
    named = [value for flag, value in options if flag == "d"] + positionals[:1]
    environment = [
        word.removeprefix("PGDATABASE=")
        for word in segment.words[:index]
        if word.startswith("PGDATABASE=")
    ]
    session = Session(
        named or environment,
        cwd,
        nesting,
        backslash_strings=turns_off_conforming_strings(" ".join(segment.words)),
    )
    if any(option_destroys(session, flag, value, cwd) for flag, value in options):
        return True
    # A file the guard can't read, such as one the command writes first or one named after a
    # `cd`, could hold anything; so could a restore script it doesn't see.
    if not all_throwaway(session.databases) and (
        any(unreadable(cwd / name) for name in segment.stdin_files) or pipes_clean_restore(upstream)
    ):
        return True
    stdin = stdin_texts(segment, cwd) + piped_texts(upstream, cwd)
    return any(session.destroys(text) for text in stdin)


def option_destroys(session: Session, flag: str, value: str, cwd: Path) -> bool:
    if flag == "c":
        substituted = [read_file(cwd / name) for name in sql_file_names(value)]
        return any(session.destroys(text) for text in [value, *substituted])
    if flag == "v":
        return session.code_destroys("body", value.partition("=")[2])
    if flag == "f" and value != "-":
        path = cwd / value
        if unreadable(path) and not all_throwaway(session.databases):
            return True
        return session.destroys(read_file(path), path.parent)
    return flag == "o" and session.pipe_destroys(value)


# pg_restore's short options that take a value, attached or as the next word.
PG_RESTORE_VALUE_OPTIONS = set("dfFIjLnNPStTUhp")


def pg_restore_options(args: list[str]) -> tuple[set[str], list[str]]:
    """pg_restore's flags (`c` for --clean, `C` for --create) and the databases it names."""
    flags: set[str] = set()
    databases: list[str] = []
    rest = iter(args)
    for arg in rest:
        if arg in {"--clean", "--create"}:
            flags.add("c" if arg == "--clean" else "C")
        elif arg.startswith("--dbname"):
            _, has_value, value = arg.partition("=")
            databases.append(value if has_value else next(rest, ""))
        elif arg.startswith("-") and not arg.startswith("--"):
            for index, flag in enumerate(arg[1:], start=2):
                if flag in PG_RESTORE_VALUE_OPTIONS:
                    value = arg[index:] or next(rest, "")
                    if flag == "d":
                        databases.append(value)
                    break
                flags.add(flag)
    return flags, databases


def restores_over_dev_database(args: list[str]) -> bool:
    """Whether `pg_restore` drops objects (`--clean`) in a database that isn't a throwaway;
    with --create, in the database the archive names, whichever that is. Without a database
    it only prints the script, judged where it is piped."""
    flags, databases = pg_restore_options(args)
    if "c" not in flags or not databases:
        return False
    return "C" in flags or not all_throwaway(databases)


def pipes_clean_restore(upstream: list[Segment]) -> bool:
    """A `pg_restore --clean` printing its script into the next command."""
    for segment in upstream:
        for index, word in enumerate(segment.words):
            if Path(word).name == "pg_restore":
                flags, _ = pg_restore_options(segment.words[index + 1 :])
                if "c" in flags:
                    return True
    return False


def drops_dev_database(args: list[str]) -> bool:
    options, positionals = parse_options(args)
    dropped = [value for flag, value in options if flag == "d"] + positionals
    return not dropped or not all(map(is_throwaway, dropped))


DROPPERS = {"dropdb": drops_dev_database, "pg_restore": restores_over_dev_database}


def shell_command(args: list[str]) -> str | None:
    """The command string a shell runs with `-c`, if it is given one."""
    has_command_flag = False
    for arg in args:
        if arg.startswith("-") and not arg.startswith("--"):
            has_command_flag = has_command_flag or "c" in arg[1:]
        elif not arg.startswith("-"):
            return arg if has_command_flag else None
    return None


def segment_denial(
    segment: Segment, upstream: list[Segment], cwd: Path, nesting: int
) -> str | None:
    for index, word in enumerate(segment.words):
        program = Path(word).name
        if (drops := DROPPERS.get(program)) is not None:
            return SQL_REASON if drops(segment.words[index + 1 :]) else None
        if program in SQL_CLIENTS:
            destroys = client_destroys(segment, index, upstream, cwd, nesting)
            return SQL_REASON if destroys else None
        if program in SHELLS:
            if (inner := shell_command(segment.words[index + 1 :])) is not None:
                return denial(inner, cwd, nesting + 1)
            scripts = stdin_texts(segment, cwd) + piped_texts(upstream, cwd)
            reasons = (denial(script, cwd, nesting + 1) for script in scripts)
            return next(filter(None, reasons), None)
        if program == "eval":
            return denial(" ".join(segment.words[index + 1 :]), cwd, nesting + 1)
    return None


def mentions(command: str, programs: set[str]) -> bool:
    return any(Path(word).name in programs for word in re.split(WORD_BREAKS, command))


def mentions_sql_client(command: str) -> bool:
    return mentions(command, SQL_CLIENTS | {"dropdb", "pg_restore"})


def docker_command(program: str, args: list[str]) -> list[str]:
    """The docker subcommand and its arguments, past docker's own options."""
    if program == "docker-compose":
        return ["compose", *args]
    index = 0
    while index < len(args) and args[index].startswith("-"):
        index += 1
        value = args[index] if index < len(args) else "-"
        if not value.startswith("-") and value not in DOCKER_GROUPS:
            index += 1
    return args[index:]


def docker_destroys_volume(command: list[str], *, under_xargs: bool) -> bool:
    padded = [*command, "", ""]
    group, action, rest = padded[0], padded[1], command[2:]
    if group == "compose" and "down" in command:
        after_down = command[command.index("down") + 1 :]
        return any(DOWN_VOLUMES_FLAG.match(word) for word in after_down)
    if group == "volume" and action in REMOVES:
        # xargs appends names the command line never shows, so any `volume rm` could hit ours.
        computed = under_xargs or any("$" in word or "`" in word for word in rest)
        return computed or any(re.search(r"db-data\b", word) for word in rest)
    if group == "system" and action == "prune":
        return any(word.startswith("--volumes") for word in rest)
    return group == "volume" and action == "prune"


def destroys_volume(words: list[str]) -> bool:
    """Only a docker word itself, so a quoted message or echo that names one passes."""
    under_xargs = False
    for index, word in enumerate(words):
        program = Path(word).name
        under_xargs = under_xargs or program == "xargs"
        if program in DOCKER_PROGRAMS:
            command = docker_command(program, words[index + 1 :])
            if docker_destroys_volume(command, under_xargs=under_xargs):
                return True
    return False


def unparsed_denial(command: str, cwd: Path) -> str | None:
    if destroys_volume(re.split(WORD_BREAKS, command)):
        return VOLUME_REASON
    unreadable = mentions_sql_client(command) and Session([], cwd).destroys(command)
    return SQL_REASON if unreadable else None


def denial(command: str, cwd: Path, nesting: int = 0) -> str | None:
    if nesting > MAX_NESTING:
        return UNJUDGED_REASON
    shell, heredocs = split_heredocs(command)
    tokens = shell_tokens(shell)
    if tokens is None:
        return unparsed_denial(command, cwd)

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
        if reason := segment_denial(part, pipeline[:-1], cwd, nesting):
            return reason
    return None


def out_of_time(_signal: int, _frame: FrameType | None) -> None:
    raise TimeoutError


def judge(command: str, cwd: Path) -> str | None:
    """Like `denial`, but a crash or timeout blocks only commands that could reach the database."""
    try:
        return denial(command, cwd)
    except Exception:  # noqa: BLE001
        return UNJUDGED_REASON if mentions(command, FAIL_CLOSED_PROGRAMS) else None


def main() -> None:
    payload = json.load(sys.stdin)
    command = str(payload.get("tool_input", {}).get("command", ""))
    cwd = Path(payload.get("cwd") or os.environ.get("CLAUDE_PROJECT_DIR") or Path.cwd())
    # Claude Code runs the command anyway if the hook itself times out, so give up well before.
    signal.signal(signal.SIGALRM, out_of_time)
    signal.alarm(TIME_LIMIT_SECONDS)
    if reason := judge(command, cwd):
        decision = {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": reason,
        }
        sys.stdout.write(json.dumps({"hookSpecificOutput": decision}))


if __name__ == "__main__":
    main()
