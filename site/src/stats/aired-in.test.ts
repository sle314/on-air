import { describe, expect, it } from "vitest";
import { airedIn, sharedEpisodes } from "@/stats/aired-in";
import type { ScopeEpisode } from "@/stats/queries";

const episode = (id: number, airDate: string): ScopeEpisode => ({
  id,
  title: `Episode ${id}`,
  airDate,
  imageUrl: null,
  durationS: 3600,
  analysed: true,
  incomplete: false,
  url: "",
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
