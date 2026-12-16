import { describe, expect, it } from "vitest";
import { airedIn, sharedEpisodes, songsByArtist } from "@/stats/aired-in";
import type { ScopeEpisode, ShowSong } from "@/stats/queries";

const episode = (id: number, airDate: string): ScopeEpisode => ({
  id,
  title: `Episode ${id}`,
  airDate,
  imageUrl: null,
  durationS: 3600,
  analysed: true,
  incomplete: false,
  url: "",
  showName: null,
});

const song = (title: string, plays: number, artistIds: number[]): ShowSong => ({
  recording: title,
  trackId: 1,
  slug: title,
  title,
  artist: "Artist",
  songKey: title,
  coverUrl: null,
  artists: artistIds.map((id) => ({ id, name: `Artist ${id}`, nameKey: "", slug: "" })),
  countries: [],
  plays,
  episodes: 1,
  firstAired: "2026-01-01",
  lastAired: "2026-01-01",
  firstReleased: null,
  genre: null,
  label: null,
});

describe("airedIn", () => {
  const episodes = [episode(1, "2026-01-01"), episode(2, "2026-02-01"), episode(3, "2026-03-01")];
  const aired = airedIn(
    [
      { recording: "a", episode: 1, plays: 1 },
      { recording: "a", episode: 3, plays: 2 },
      { recording: "b", episode: 3, plays: 1 },
      { recording: "b", episode: 2, plays: 1 },
      { recording: "c", episode: 9, plays: 1 },
    ],
    episodes,
  );

  it("lists each song's episodes newest first, with its plays in each", () => {
    expect(aired.get("a")?.map(({ id, plays }) => [id, plays])).toEqual([
      [3, 2],
      [1, 1],
    ]);
    expect(aired.get("b")?.map(({ id }) => id)).toEqual([3, 2]);
  });

  it("leaves out episodes outside the ones counted", () => {
    expect(aired.has("c")).toBe(false);
  });

  it("finds the episodes two songs share", () => {
    expect(sharedEpisodes(aired, "a", ["b"]).map(({ id }) => id)).toEqual([3]);
    expect(sharedEpisodes(aired, "a", [])).toEqual([]);
    expect(sharedEpisodes(aired, "missing", ["a"])).toEqual([]);
  });
});

describe("songsByArtist", () => {
  it("gives each credited artist their songs, most played first", () => {
    const byArtist = songsByArtist([song("x", 1, [1]), song("y", 3, [1, 2]), song("z", 2, [2])]);
    expect(byArtist.get(1)?.map(({ title }) => title)).toEqual(["y", "x"]);
    expect(byArtist.get(2)?.map(({ title }) => title)).toEqual(["y", "z"]);
  });
});
