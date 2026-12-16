import json
import unicodedata
from pathlib import Path

import pytest

from audio_scraper.catalog.credits import name_key

# The site folds search input the same way; its tests read the same cases.
FIXTURE = Path(__file__).parent.parent / "fixtures" / "fold_cases.json"
CASES = json.loads(FIXTURE.read_text("utf-8"))


@pytest.mark.parametrize("case", CASES, ids=[case["text"] for case in CASES])
def test_name_key_matches_the_shared_cases(case: dict[str, str]) -> None:
    assert name_key(case["text"]) == case["key"]


def test_the_sites_fold_tables_match_this_pythons_unicode() -> None:
    tables = Path(__file__).parents[3] / "site" / "src" / "search" / "unicode.generated.ts"
    header = tables.read_text("utf-8").splitlines()[0]
    assert f"(Unicode {unicodedata.unidata_version})" in header, (
        "Regenerate the site's tables: cd site && "
        "uv run --project ../pipeline python scripts/unicode-tables.py"
    )
