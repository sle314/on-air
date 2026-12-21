import { describe, expect, it } from "vitest";
import {
  catalogues,
  decadeSongs,
  decades,
  evergreens,
  favourites,
  heardOnce,
  LISTED,
  missing,
  oldest,
  pairs,
  shares,
  totals,
  typicalYear,
} from "@/stats/highlights";
import type { ArtistStat, SongStat } from "@/stats/queries";
import { artistStat, songStat } from "@/testing/stats-rows";

const artist = (name: string, plays: number, songs: number): ArtistStat =>
  artistStat(name, { id: plays * 100 + songs, plays, songs });

const episodesOf = ({ episodes }: { episodes: number }) => episodes;
const names = (found: { name: string }[]) => found.map((entry) => entry.name);
const titles = (found: SongStat[]) => found.map((entry) => entry.title);

describe("highlights", () => {
  it("count airings, songs, artists, those aired once, countries and release years", () => {
    const songs = [
      songStat("a", { plays: 3, countries: ["HR", "YU"], firstReleased: "1984-05-01" }),
      songStat("b", { countries: ["HR"], firstReleased: "2001" }),
      songStat("c"),
    ];
    expect(totals(songs, [artist("x", 4, 2), artist("y", 1, 1)])).toEqual({
      airings: 5,
      songs: 3,
      artists: 2,
      airedOnce: 2,
      artistsOnce: 1,
      countries: 2,
      released: { first: 1984, last: 2001 },
    });
    expect(totals([songStat("d")], []).released).toBeNull();
  });

  it("find favourites by plays per song once they have a few plays, and deep catalogues", () => {
    const artists = [
      artist("Many songs", 8, 8),
      artist("Ekatarina Velika", 11, 5),
      artist("Suede", 6, 3),
      artist("Two plays", 2, 1),
      artist("Strokes", 4, 2),
    ];
    expect(names(favourites(artists))).toEqual(["Ekatarina Velika", "Suede", "Strokes"]);
    const deep = [artist("Clash", 9, 8), artist("Azra", 7, 7), artist("One", 9, 1)];
    expect(names(catalogues(deep))).toEqual(["Clash", "Azra"]);
  });

  it("find songs back after the longest stretch, never ones aired on one day", () => {
    const songs = [
      songStat("Short", { firstAired: "2026-05-01", lastAired: "2026-06-01" }),
      songStat("Long", { firstAired: "2026-01-01", lastAired: "2026-12-01" }),
      songStat("Once", { plays: 2 }),
    ];
    expect(titles(evergreens(songs))).toEqual(["Long", "Short"]);
    const sameStretch = { firstAired: "2026-01-01", lastAired: "2026-02-01" };
    expect(
      titles(
        evergreens([
          songStat("Fewer", { ...sameStretch, plays: 2 }),
          songStat("More", { ...sameStretch, plays: 5 }),
        ]),
      ),
    ).toEqual(["More", "Fewer"]);
  });

  it("count airings by decade with empty decades between, and the typical year", () => {
    const songs = [
      songStat("a", { firstReleased: "1965-03", plays: 2 }),
      songStat("b", { firstReleased: "1987" }),
      songStat("c", { firstReleased: "1989-01-01" }),
      songStat("d"),
    ];
    expect(decades(songs)).toEqual([
      { start: 1960, plays: 2 },
      { start: 1970, plays: 0 },
      { start: 1980, plays: 2 },
    ]);
    expect(typicalYear(songs)).toBe(1965);
    expect(titles(oldest(songs))).toEqual(["a", "b", "c"]);
    expect(titles(decadeSongs(songs, 1980, 10))).toEqual(["b", "c"]);
    expect(titles(decadeSongs(songs, 1980, 1))).toEqual(["b"]);
    const edges = [
      songStat("1979", { firstReleased: "1979" }),
      songStat("1990", { firstReleased: "1990-01-01" }),
    ];
    expect(decadeSongs(edges, 1980, 10)).toEqual([]);
    expect(titles(decadeSongs(edges, 1990, 10))).toEqual(["1990"]);
    expect(decadeSongs(songs, 1970, 10)).toEqual([]);
    expect(decades([songStat("e")])).toEqual([]);
    expect(typicalYear([])).toBeNull();
  });

  it("give shares of all airings, a song counting once for each of its values", () => {
    const songs = [
      songStat("a", { plays: 3, countries: ["RS", "YU"] }),
      songStat("b", { countries: ["GB"] }),
    ];
    expect(shares(songs, (found) => found.countries)).toEqual([
      { key: "RS", name: "RS", plays: 3, share: 0.75 },
      { key: "YU", name: "YU", plays: 3, share: 0.75 },
      { key: "GB", name: "GB", plays: 1, share: 0.25 },
    ]);
    expect(shares(songs, (found) => [found.genre])).toEqual([]);
  });

  it("keep pairs only when both songs are counted, at most a scrolling box's worth", () => {
    const songs = [songStat("a"), songStat("b")];
    const found = [
      { first: "a", second: "gone", episodes: 3 },
      { first: "a", second: "b", episodes: 2 },
    ];
    expect(
      pairs(found, songs, episodesOf).map(([a, b, count]) => [a.title, b.title, count]),
    ).toEqual([["a", "b", 2]]);
    const many = Array.from({ length: LISTED + 5 }, (_, index) => songStat(`s${index}`));
    const manyFound = many
      .slice(1)
      .map((song) => ({ first: "s0", second: song.title, episodes: 2 }));
    const kept = pairs(manyFound, many, episodesOf);
    expect(kept).toHaveLength(LISTED);
    expect(kept.at(-1)?.[1].title).toBe(`s${LISTED}`);
  });

  it("find artists aired often but away the longest, never one heard on the latest day", () => {
    const at = (name: string, plays: number, lastAired: string) =>
      artistStat(name, { id: plays, plays, lastAired });
    const artists = [
      at("Latest", 9, "2026-06-01"),
      at("Long gone", 3, "2025-01-01"),
      at("Gone", 5, "2026-01-01"),
      at("Twice", 2, "2024-01-01"),
    ];
    expect(names(missing(artists, "2026-06-01"))).toEqual(["Long gone", "Gone"]);
    // A filter can leave out whoever aired on the scope's latest day.
    expect(names(missing(artists, "2026-07-01"))).toEqual(["Long gone", "Gone", "Latest"]);
  });

  it("count each artist's songs heard once, of artists with more than one", () => {
    const credit = (id: number) => ({ id, name: String(id), slug: String(id), nameKey: "" });
    const songs = [
      songStat("a", { artists: [credit(1)] }),
      songStat("b", { artists: [credit(1), credit(2)] }),
      songStat("c", { artists: [credit(2)], plays: 4 }),
      songStat("d", { artists: [credit(3)] }),
    ];
    const artists = [1, 2, 3].map((id) => artistStat(String(id), { id }));
    expect(heardOnce(artists, songs).map(({ artist, count }) => [artist.name, count])).toEqual([
      ["1", 2],
    ]);
  });
});
