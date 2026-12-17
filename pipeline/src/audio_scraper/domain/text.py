import re
import unicodedata

_BRACKETED = re.compile(r"[\(\[].*?[\)\]]")
_DASH_SUFFIX = re.compile(r"\s[-\u2013\u2014]\s.*")
_LEADING_ARTICLE = re.compile(r"^the\s+")
_FEATURING = re.compile(r"\b(feat|ft|featuring)\b.*")
_NON_WORD = re.compile(r"[^\w]+")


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
    return words(fold(text))


def words(text: str) -> str:
    return " ".join(_NON_WORD.sub(" ", text).split())
