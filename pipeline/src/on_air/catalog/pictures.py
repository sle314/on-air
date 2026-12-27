from collections.abc import Iterable

from on_air.catalog.facts import ArtistFacts, ArtistImage, ArtistImageSource


class ArtistPictures:
    """One picture per artist: a band's logo, which reads best small, then a press photo, which
    shows the artist posed and lit, then any other photo (often a concert taken from afar)."""

    def __init__(self, logos_or_photos: ArtistImageSource, press: ArtistImageSource) -> None:
        self._logos_or_photos = logos_or_photos
        self._press = press
        self.complete = True

    async def artist_images(self, artists: Iterable[ArtistFacts]) -> dict[str, ArtistImage]:
        artists = list(artists)
        free = await self._logos_or_photos.artist_images(artists)
        press = await self._press.artist_images(artists)
        self.complete = self._logos_or_photos.complete and self._press.complete
        logos = {key: image for key, image in free.items() if image.kind == "logo"}
        return free | press | logos
