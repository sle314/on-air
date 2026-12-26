import re
import unicodedata

_BRACKETED = re.compile(r"[\(\[].*?[\)\]]")
_DASH_SUFFIX = re.compile(r"\s[-\u2013\u2014]\s.*")
_LEADING_ARTICLE = re.compile(r"^the\s+")
_FEATURING = re.compile(r"\b(feat|ft|featuring)\b.*")
_NON_WORD = re.compile(r"[^\w]+")
# Letters Unicode doesn't decompose into a base letter and an accent.
_PLAIN_LETTERS = str.maketrans(
    {"\N{LATIN SMALL LETTER DOTLESS I}": "i", "ł": "l", "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss"}
)
# "and" in the languages our artists' names come in, which services spell or leave out.
_JOINING_WORDS = frozenset(["and", "e", "et", "i", "y", "und"])


def fold(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.replace("đ", "dj").replace("Đ", "Dj"))
    return "".join(c for c in decomposed if not unicodedata.combining(c)).casefold()


def format_clock(seconds: float) -> str:
    minutes, secs = divmod(round(seconds), 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours}:{minutes:02}:{secs:02}"


def normalize_name(text: str) -> str:
    stripped = _FEATURING.sub("", _BRACKETED.sub("", _DASH_SUFFIX.sub("", fold(text))))
    return _LEADING_ARTICLE.sub("", words(stripped))


def name_key(text: str) -> str:
    """The folded name's words; for a name without any ("!!!", "+/-"), the folded name
    itself, so such names never share an empty key."""
    folded = fold(text)
    return words(folded) or " ".join(folded.split())


def artist_match_key(text: str) -> str:
    """Looser than name_key, for telling whether two services' names mean one artist:
    "Ricchi e Poveri", "The Brothers and Sisters" and "Łukasz" match "Ricchi & Poveri",
    "Brothers & Sisters" and "Lukasz"."""
    named = name_key(text).translate(_PLAIN_LETTERS).split()
    if named[:1] == ["the"]:
        named = named[1:]
    # Only between words, so "I Monster" and "E-40" keep their first letter.
    kept = [
        word
        for at, word in enumerate(named)
        if not (word in _JOINING_WORDS and 0 < at < len(named) - 1)
    ]
    return " ".join(kept) or name_key(text)


def words(text: str) -> str:
    return " ".join(_NON_WORD.sub(" ", text).split())


def written_in_latin(text: str) -> bool:
    """Whether every letter is a Latin one, accented or not: "Đorđe" is, "Ђорђе" isn't."""
    return all(unicodedata.name(char, "").startswith("LATIN") for char in text if char.isalpha())
