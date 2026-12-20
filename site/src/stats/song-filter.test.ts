import { describe, expect, it } from "vitest";
import { ANY_SONG } from "@/db/scope";
import type { ArtistStat, SongStat } from "@/stats/queries";
import {
  artistsOfSongs,
  genresOf,
  keptSongs,
  matchesSearch,
  searchWords,
} from "@/stats/song-filter";
import { artistStat, songStat } from "@/testing/stats-rows";

const credit = (id: number) => ({ id, name: `Artist ${id}`, nameKey: "", slug: "" });

const artist = (id: number): ArtistStat =>
  artistStat(`Artist ${id}`, { ...credit(id), plays: 99, songs: 99, lastAired: "2000-01-01" });

const none = ANY_SONG;
const titles = (songs: SongStat[]) => songs.map(({ title }) => title);

describe("keptSongs", () => {
  const songs = [
    songStat("rock", { genre: "Rock", firstReleased: "1975-10" }),
    songStat("jazz", { genre: "Jazz", firstReleased: "1959" }),
    songStat("bare"),
  ];

  it("keeps songs of any named genre, released within the years, or everything when nothing is set", () => {
    expect(keptSongs(songs, none)).toBe(songs);
    expect(titles(keptSongs(songs, { ...none, genres: ["Rock", "Jazz"] }))).toEqual([
      "rock",
      "jazz",
    ]);
    expect(titles(keptSongs(songs, { ...none, genres: ["Soul"] }))).toEqual([]);
    // A song with no release year is left out of any range.
    expect(titles(keptSongs(songs, { ...none, releasedFrom: 1960 }))).toEqual(["rock"]);
    expect(titles(keptSongs(songs, { ...none, releasedTo: 1975 }))).toEqual(["rock", "jazz"]);
  });
});

describe("matchesSearch", () => {
  const song = songStat("Ljubav je Sve", {
    artist: "Prljavo Kazalište feat. Đorđe",
    artists: [{ id: 1, name: "Prljavo Kazalište", nameKey: "", slug: "" }],
    label: "Jugoton",
    genre: "Rock",
  });
  const matches = (search: string) => matchesSearch(song, searchWords(search));

  it("finds every word somewhere in the title, artists, label or genre, however accented", () => {
    expect(matches("ljubav")).toBe(true);
    expect(matches("KAZALISTE ljubav")).toBe(true);
    expect(matches("jugo")).toBe(true);
    expect(matches("rock")).toBe(true);
    expect(matches("đorđe")).toBe(true);
    expect(matches("djordje")).toBe(true);
    expect(matches("ljubav jazz")).toBe(false);
  });

  it("keeps everything when the search holds no words", () => {
    expect(searchWords(null)).toEqual([]);
    expect(matches("")).toBe(true);
  });

  it("is applied with the other filters", () => {
    expect(titles(keptSongs([song, songStat("other")], { ...none, search: "jugoton" }))).toEqual([
      "Ljubav je Sve",
    ]);
  });
});

describe("artistsOfSongs", () => {
  it("counts each artist from the kept songs alone, dropping those left with none", () => {
    const kept = [
      songStat("a", { plays: 3, lastAired: "2026-03-01", artists: [credit(1), credit(2)] }),
      songStat("b", { plays: 2, lastAired: "2026-01-01", artists: [credit(1)] }),
    ];
    expect(artistsOfSongs(kept, [artist(1), artist(2), artist(3)])).toMatchObject([
      { id: 1, plays: 5, songs: 2, lastAired: "2026-03-01" },
      { id: 2, plays: 3, songs: 1, lastAired: "2026-03-01" },
    ]);
  });
});

describe("genresOf", () => {
  it("lists the genres once each, by name", () => {
    expect(
      genresOf([
        songStat("x", { genre: "Rock" }),
        songStat("y", { genre: "Jazz" }),
        songStat("z", { genre: "Rock" }),
        songStat("w"),
      ]),
    ).toEqual(["Jazz", "Rock"]);
  });
});
