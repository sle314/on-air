from on_air.domain.concerts import City, Concert, ConcertSet, ConcertSong, Venue
from on_air.setlists.answers import Setlist, Song
from on_air.setlists.answers import Venue as ListedVenue


def concert_of(setlist: Setlist) -> Concert:
    """A setlist as this project keeps a concert, nothing of the service's own in it, nor the
    note its users wrote on the whole concert; notes on its songs are kept."""
    return Concert(
        id=setlist.id,
        date=setlist.event_date,
        venue=_venue(setlist.venue),
        tour=setlist.tour.name if setlist.tour else None,
        sets=tuple(
            ConcertSet(
                name=part.name,
                encore=part.encore,
                songs=tuple(_song(song) for song in part.songs),
            )
            for part in setlist.sets.parts
        ),
    )


def _venue(venue: ListedVenue | None) -> Venue | None:
    if venue is None or not venue.name:
        return None
    city = venue.city
    return Venue(
        id=venue.id,
        name=venue.name,
        city=City(
            id=city.id,
            name=city.name,
            state=city.state,
            country=city.country.code if city.country else None,
        )
        if city
        else None,
    )


def _song(song: Song) -> ConcertSong:
    return ConcertSong(
        title=song.name,
        artist=song.cover.name if song.cover else None,
        artist_mbid=song.cover.mbid if song.cover else None,
        tape=song.tape,
        guest=song.guest.name if song.guest else None,
        note=song.info,
    )
