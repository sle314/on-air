import { describe, expect, it } from "vitest";
import { highlightsInput } from "@/stats/highlights-input";
import type { ArtistStat, SongStat } from "@/stats/queries";
import { parseStatsQuery } from "@/stats/stats-query";
import { artistStat, songStat } from "@/testing/stats-rows";

const azra = artistStat("Azra", { id: 1, nameKey: "azra", slug: "azra", countries: ["HR"] });
const queen = artistStat("Queen", { id: 2, nameKey: "queen", slug: "queen", countries: ["GB"] });
const by = (artist: ArtistStat, title: string, countries: string[]): SongStat =>
  songStat(title, {
    artist: artist.name,
    artists: [{ id: artist.id, name: artist.name, nameKey: artist.nameKey, slug: artist.slug }],
    countries,
  });

const songs = [
  by(azra, "Balkan", ["HR"]),
  by(azra, "Londonski", ["GB"]),
  by(queen, "Bohemian", ["GB"]),
];

const data = (query: string) => ({
  query: parseStatsQuery(Object.fromEntries(new URLSearchParams(query))),
  songs,
  artists: [azra, queen],
});
const titles = (found: SongStat[]) => found.map(({ title }) => title);

describe("highlightsInput", () => {
  it("keeps songs and artists by country but counts each artist's songs from anywhere", () => {
    const input = highlightsInput(data("country=HR&artist=Azra"));
    expect(titles(input.songs)).toEqual(["Balkan"]);
    expect(input.artists).toEqual([azra]);
    expect(titles(input.artistSongs)).toEqual(["Balkan", "Londonski", "Bohemian"]);
    expect(input.picked.focus?.kind === "artist" && titles(input.picked.focus.songs)).toEqual([
      "Balkan",
      "Londonski",
    ]);
  });

  it("finds a picked artist only among those the country filter keeps", () => {
    expect(highlightsInput(data("country=HR&artist=Queen")).picked).toMatchObject({
      artist: null,
      unknown: { artist: true },
    });
  });
});
