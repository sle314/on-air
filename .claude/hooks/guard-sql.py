#!/usr/bin/env python3
"""Blocks shell commands that would destroy data in the dev database.

Throwaway databases (`audio_scraper_fixtures`, test databases) are fine when the command
names them; anything else that drops, truncates or deletes without a `where` is refused,
since the dev database is what `psql` and the scripts reach by default.
"""

import json
import re
import sys

command = json.load(sys.stdin).get("tool_input", {}).get("command", "")

runs_sql = re.search(r"\b(psql|pgcli|dropdb)\b", command)
destructive = re.search(r"\bdropdb\b", command) or (
    runs_sql
    and (
        re.search(r"\b(drop\s+(database|table|schema)|truncate)\b", command, re.IGNORECASE)
        or (
            re.search(r"\bdelete\s+from\b", command, re.IGNORECASE)
            and not re.search(r"\bwhere\b", command, re.IGNORECASE)
        )
    )
)
names_dev = re.search(r"audio_scraper(?!\w)", command)
names_throwaway = re.search(r"audio_scraper_\w+", command)

if destructive and (names_dev or not names_throwaway):
    sys.stdout.write(
        json.dumps(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "deny",
                    "permissionDecisionReason": (
                        "Destructive SQL against the dev database (audio_scraper) is blocked."
                        " Fix data by fixing the pipeline and running `load` again; for a"
                        " throwaway database, name it in the command. Ask the user if this"
                        " really has to run."
                    ),
                }
            }
        )
    )
