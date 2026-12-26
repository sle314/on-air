from on_air.catalog.album_matching import album_song_keys, played_keys


def test_medleys_split_and_a_part_answers_to_its_bare_name_but_not_to_another_part() -> None:
    assert played_keys("Stronger / (You Drive Me) Crazy") == {"stronger", "you drive me crazy"}
    assert album_song_keys("Long Slow Goodbye / Hidden Finale") >= {"long slow goodbye"}
    lightning = album_song_keys("The Lord of Lightning, Pt. 1")
    assert "the lord of lightning" in lightning
    assert not lightning & played_keys("The Lord of Lightning, Pt. 2")
