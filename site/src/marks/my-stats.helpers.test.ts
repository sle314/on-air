import { describe, expect, it } from "vitest";
import type { SetlistPlay } from "@/live/queries";
import {
  concertsByYear,
  heardTogether,
  longestWait,
  toursSeen,
  waitIn,
} from "@/marks/my-stats.helpers";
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

describe("longestWait", () => {
  it("finds the longest stretch between concerts in a row, said in days, months or years", () => {
    const wait = longestWait(["2025-06-01", "2020-03-15", "2025-01-01", "2023-01-01"]);
    expect(wait).toEqual({ from: "2020-03-15", to: "2023-01-01" });
    expect(wait && waitIn(wait)).toEqual({ unit: "years", count: 2 });
    expect(waitIn({ from: "2025-01-01", to: "2025-06-01" })).toEqual({ unit: "months", count: 5 });
    expect(waitIn({ from: "2025-01-31", to: "2025-03-02" })).toEqual({ unit: "days", count: 30 });
    expect(longestWait(["2025-01-01"])).toBeNull();
  });
});

describe("toursSeen and concertsByYear", () => {
  it("counts the tours and years of the visitor's concerts, the most seen tour and latest year first", () => {
    const concerts = [
      { date: "2024-05-01", tour: "Old Tour", bandName: "B" },
      { date: "2025-02-01", tour: "New Tour", bandName: "A" },
      { date: "2025-03-01", tour: "New Tour", bandName: "B" },
      { date: "2025-04-01", tour: null, bandName: "B" },
    ];
    expect(toursSeen(concerts)).toEqual([
      { name: "New Tour", concerts: 2 },
      { name: "Old Tour", concerts: 1 },
    ]);
    expect(concertsByYear(concerts)).toEqual([
      { year: 2025, bands: ["B", "A"], concerts: 3 },
      { year: 2024, bands: ["B"], concerts: 1 },
    ]);
  });
});
