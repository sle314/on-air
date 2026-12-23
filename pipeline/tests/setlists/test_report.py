from on_air.answers import Record
from on_air.domain.bands import Band
from on_air.domain.concerts import BandConcerts
from on_air.setlists.answers import Setlist
from on_air.setlists.convert import concert_of
from on_air.setlists.matching import Joined, LiveMatch, RadioSong, RadioSongs
from on_air.setlists.report import report
from tests.setlists.test_fetch import BAND, FETCHED_AT, MBID, setlist

OTHER_MBID = "00000000-0000-4000-8000-000000000002"


def aired(recording: str, artist: str, title: str, plays: int = 1, *mbids: str) -> RadioSong:
    return RadioSong(0, recording, artist, title, frozenset(mbids), plays)


def recording(match: LiveMatch) -> str | None:
    return match.song.recording if match.song else None


RADIO = RadioSongs(
    [
        aired("r-first", "The Invented", "First Song"),
        aired("r-second", "Invented", "Second Song (Live)"),
        aired("r-renamed", "Invented Band", "Third Song", 2, MBID),
        aired("r-twice-a", "The Invented", "Twin", 3),
        aired("r-twice-b", "The Invented", "Twin", 5),
        aired("r-covered", "Someone Else", "Borrowed Tune"),
    ]
)


def test_a_song_joins_by_artist_and_title_the_surest_way_first() -> None:
    assert (
        RADIO.match("The Invented", MBID, "first song!").song
        == RADIO.match("Invented", None, "First Song").song
    )
    match = RADIO.match("The Invented", MBID, "First Song")
    assert (match.joined, recording(match)) == (Joined.EXACT, "r-first")


def test_a_title_naming_a_version_still_joins_by_its_plain_title() -> None:
    match = RADIO.match("The Invented", None, "Second Song")
    assert (match.joined, recording(match)) == (Joined.PLAIN, "r-second")


def test_an_artist_named_differently_joins_by_musicbrainz_id() -> None:
    match = RADIO.match("The Invented", MBID, "Third Song")
    assert (match.joined, recording(match)) == (Joined.MBID, "r-renamed")
    assert RADIO.match("The Invented", OTHER_MBID, "Third Song").joined == Joined.NEW


def test_several_recordings_give_the_most_played_flagged() -> None:
    match = RADIO.match("The Invented", None, "Twin")
    assert recording(match) == "r-twice-b"
    assert match.passed_over == 1
    assert match.ambiguous


def concert(number: int, *songs: Record) -> Setlist:
    return Setlist.model_validate(setlist(number, list(songs)) if songs else _empty(number))


def _empty(number: int) -> Record:
    return {**setlist(number), "sets": {"set": []}}


def test_the_report_counts_songs_once_each_and_leaves_out_tapes_and_nameless() -> None:
    band = Band(slug=BAND.slug, mbid=MBID, titles={"1st Song": "First Song"})
    setlists = [
        concert(1, {"name": "First Song"}, {"name": "Intro", "tape": True}, {"name": ""}),
        concert(
            2, {"name": "1st Song"}, {"name": "Borrowed Tune", "cover": {"name": "Someone Else"}}
        ),
        concert(3, {"name": "Brand New"}, {"name": "First Song / Twin"}),
        concert(4),
    ]
    saved = BandConcerts(
        band="The Invented",
        mbid=MBID,
        synced_at=FETCHED_AT,
        concerts=tuple(concert_of(each) for each in setlists),
    )
    found = report(band, saved, RADIO)
    assert (found.band, found.concerts, found.empty) == ("The Invented", 4, 1)
    assert (found.performances, found.tapes, found.nameless) == (5, 1, 1)
    first, *rest = found.songs
    assert (first.title, first.performances, len(first.concerts)) == ("First Song", 2, 2)
    by_title = {song.title: song for song in rest}
    covered = by_title["Borrowed Tune"]
    assert covered.cover
    assert recording(covered.match) == "r-covered"
    assert by_title["Brand New"].match.joined == Joined.NEW
    assert [song.title for song in found.medleys] == ["First Song / Twin"]
    assert found.by_join() == {Joined.EXACT.value: 2, Joined.NEW.value: 2}
