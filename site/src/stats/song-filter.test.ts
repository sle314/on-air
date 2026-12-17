import { describe, expect, it } from "vitest";
import type { ShowArtist, ShowSong } from "@/stats/queries";
import { artistsOfSongs, genresOf, keptSongs } from "@/stats/song-filter";
import { showArtist, showSong } from "@/testing/stats-rows";

const credit = (id: number) => ({ id, name: `Artist ${id}`, nameKey: "", slug: "" });

const artist = (id: number): ShowArtist =>
  showArtist(`Artist ${id}`, { ...credit(id), plays: 99, songs: 99, lastAired: "2000-01-01" });

const none = { genres: [], releasedFrom: null, releasedTo: null };
const titles = (songs: ShowSong[]) => songs.map(({ title }) => title);

describe("keptSongs", () => {
  const songs = [
    showSong("rock", { genre: "Rock", firstReleased: "1975-10" }),
    showSong("jazz", { genre: "Jazz", firstReleased: "1959" }),
    showSong("bare"),
  ];

  it("keeps everything when nothing is set", () => {
    expect(keptSongs(songs, none)).toBe(songs);
  });

  it("keeps songs of any named genre", () => {
    expect(titles(keptSongs(songs, { ...none, genres: ["Rock", "Jazz"] }))).toEqual([
      "rock",
      "jazz",
    ]);
    expect(titles(keptSongs(songs, { ...none, genres: ["Soul"] }))).toEqual([]);
  });

  it("keeps songs released within the years, leaving out those with no year", () => {
    expect(titles(keptSongs(songs, { ...none, releasedFrom: 1960 }))).toEqual(["rock"]);
    expect(titles(keptSongs(songs, { ...none, releasedTo: 1975 }))).toEqual(["rock", "jazz"]);
  });
});

describe("artistsOfSongs", () => {
  it("counts each artist from the kept songs alone, dropping those left with none", () => {
    const kept = [
      showSong("a", { plays: 3, lastAired: "2026-03-01", artists: [credit(1), credit(2)] }),
      showSong("b", { plays: 2, lastAired: "2026-01-01", artists: [credit(1)] }),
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
        showSong("x", { genre: "Rock" }),
        showSong("y", { genre: "Jazz" }),
        showSong("z", { genre: "Rock" }),
        showSong("w"),
      ]),
    ).toEqual(["Jazz", "Rock"]);
  });
});
