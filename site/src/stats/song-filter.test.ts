import { describe, expect, it } from "vitest";
import type { ShowArtist, ShowSong } from "@/stats/queries";
import { artistsOfSongs, keptSongs, valuesOf } from "@/stats/song-filter";

const song = (title: string, fields: Partial<ShowSong> = {}): ShowSong => ({
  recording: title,
  trackId: 1,
  slug: title,
  title,
  artist: "Artist",
  songKey: title,
  coverUrl: null,
  artists: [],
  countries: [],
  plays: 1,
  episodes: 1,
  firstAired: "2026-01-01",
  lastAired: "2026-01-01",
  firstReleased: null,
  genre: null,
  label: null,
  ...fields,
});

const credit = (id: number) => ({ id, name: `Artist ${id}`, nameKey: "", slug: "" });

const artist = (id: number): ShowArtist => ({
  ...credit(id),
  countries: [],
  plays: 99,
  songs: 99,
  lastAired: "2000-01-01",
  imageUrl: null,
});

const none = { genres: [], labels: [], releasedFrom: null, releasedTo: null };
const titles = (songs: ShowSong[]) => songs.map(({ title }) => title);

describe("keptSongs", () => {
  const songs = [
    song("rock", { genre: "Rock", label: "EMI", firstReleased: "1975-10" }),
    song("jazz", { genre: "Jazz", label: "Blue Note", firstReleased: "1959" }),
    song("bare"),
  ];

  it("keeps everything when nothing is set", () => {
    expect(keptSongs(songs, none)).toBe(songs);
  });

  it("keeps songs of any named genre and any named label", () => {
    expect(titles(keptSongs(songs, { ...none, genres: ["Rock", "Jazz"] }))).toEqual([
      "rock",
      "jazz",
    ]);
    expect(titles(keptSongs(songs, { ...none, genres: ["Rock"], labels: ["Blue Note"] }))).toEqual(
      [],
    );
  });

  it("keeps songs released within the years, leaving out those with no year", () => {
    expect(titles(keptSongs(songs, { ...none, releasedFrom: 1960 }))).toEqual(["rock"]);
    expect(titles(keptSongs(songs, { ...none, releasedTo: 1975 }))).toEqual(["rock", "jazz"]);
  });
});

describe("artistsOfSongs", () => {
  it("counts each artist from the kept songs alone, dropping those left with none", () => {
    const kept = [
      song("a", { plays: 3, lastAired: "2026-03-01", artists: [credit(1), credit(2)] }),
      song("b", { plays: 2, lastAired: "2026-01-01", artists: [credit(1)] }),
    ];
    expect(artistsOfSongs(kept, [artist(1), artist(2), artist(3)])).toMatchObject([
      { id: 1, plays: 5, songs: 2, lastAired: "2026-03-01" },
      { id: 2, plays: 3, songs: 1, lastAired: "2026-03-01" },
    ]);
  });
});

describe("valuesOf", () => {
  it("lists a field's values once each, by name", () => {
    expect(
      valuesOf(
        [
          song("x", { genre: "Rock" }),
          song("y", { genre: "Jazz" }),
          song("z", { genre: "Rock" }),
          song("w"),
        ],
        "genre",
      ),
    ).toEqual(["Jazz", "Rock"]);
  });
});
