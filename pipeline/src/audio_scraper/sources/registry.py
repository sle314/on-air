from collections.abc import Iterable

from audio_scraper.sources.base import Source


class UnsupportedSourceError(LookupError):
    pass


class SourceRegistry:
    def __init__(self, sources: Iterable[Source]) -> None:
        self._sources = {source.name: source for source in sources}

    def by_name(self, name: str) -> Source:
        if source := self._sources.get(name):
            return source
        raise UnsupportedSourceError(name)

    def for_url(self, url: str) -> Source:
        if source := next((s for s in self._sources.values() if s.handles(url)), None):
            return source
        raise UnsupportedSourceError(url)
