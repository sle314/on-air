import { describe, expect, it } from "vitest";
import type { SetlistPlay } from "@/live/queries";
import { heardTogether } from "@/marks/my-stats.helpers";
import type { SongStat } from "@/stats/queries";

const song = (recording: string, episodes: number) =>
  ({ recording, title: recording, episodes }) as SongStat;
const play = (concert: number, recording: string): SetlistPlay => ({
  concert,
  date: "2025-01-01",
  recording,
  encore: false,
});

describe("heardTogether", () => {
  it("counts each pair once a concert, keeps those heard together twice, and only at the visitor's", () => {
    const songs = [song("a", 9), song("b", 5), song("c", 4), song("d", 1)];
    const plays = [
      ...["a", "b", "c", "a"].map((recording) => play(1, recording)),
      ...["b", "a", "c", "d"].map((recording) => play(2, recording)),
      ...["c", "d", "a"].map((recording) => play(3, recording)),
      ...["c", "d"].map((recording) => play(4, recording)),
    ];
    const pairs = heardTogether(plays, new Set([1, 2, 3]), songs);
    expect(
      pairs.map((pair) => [pair.first.recording, pair.second.recording, pair.concerts]),
    ).toEqual([
      ["a", "c", 3],
      ["a", "b", 2],
      ["a", "d", 2],
      ["b", "c", 2],
      ["c", "d", 2],
    ]);
  });
});
