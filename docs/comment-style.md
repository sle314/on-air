# Comments and logging

The rules for comments and log messages in this repo, pipeline and site alike. Read this
before writing or editing code: deciding a line needs no comment is a decision these rules
govern too.

## Comments

Ask first: would a clearer name or a smaller function make the comment unnecessary? If so,
do that instead. A name travels with the code; a comment drifts away from it.

A comment earns its place only by saying something the code cannot say about itself: why it
is this way, what breaks if it changes, which of two readings is meant, a constraint or
gotcha from outside the code.

```python
# Replace atomically so an interrupted run never leaves a half-written cache behind.
```

Never:

- Restate what the code does (`# loop over the episodes`).
- Describe the change or the task (`# added for the backfill`, ticket numbers): that belongs
  in the commit message.
- Leave a TODO with no concrete follow-up.
- Keep a comment the code no longer matches: fix it or delete it.

Write for a newcomer who has never seen this codebase or its history: no project jargon
they can't look up. Keep it as short as it can be, one line when possible. Docstrings follow
the same rules: one line that says what the function is for, more only for a real why.

## Logging

The message is a short, stable, underscored event name; all variable data goes in `extra`:

```python
LOG.info("episode_loaded", extra={"episode_id": episode.id, "plays": len(plays)})
```

- Never format data into the message (no f-strings, no `%`-args). Ruff enforces this.
- For an exception, keep the level the situation deserves and add `exc_info=True`:
  `LOG.warning(...)` for a handled, expected degradation, `LOG.error(...)` for a real error.
  Don't raise a warning to an error just to get the traceback.
- Inside `except`, `exc_info=True` picks up the current exception; there's no need for
  `except ... as e` just to log it. Prefer `LOG.error(..., exc_info=True)` over
  `LOG.exception(...)`, so the level is always visible.
