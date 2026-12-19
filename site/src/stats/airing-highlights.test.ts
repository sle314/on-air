import { describe, expect, it } from "vitest";
import { agesByYear, episodeEndSongs, newcomers, streaks } from "@/stats/airing-highlights";
import type { EpisodeLink, ScopeEpisode } from "@/stats/queries";
import { songStat } from "@/testing/stats-rows";

/** Analysed episodes aired on these days, newest first as the scope lists them. */
const episodesOn = (...days: string[]): ScopeEpisode[] =>
  days
    .map((airDate, index) => ({
      id: index + 1,
      title: airDate,
      airDate,
      imageUrl: null,
      durationS: 7200,
      url: "",
      analysed: true,
      incomplete: false,
    }))
    .toReversed();

const link = (recording: string, episode: number, plays = 1): EpisodeLink => ({
  recording,
  episode,
  plays,
});

const titles = (found: { song: { title: string } }[]) => found.map((entry) => entry.song.title);

describe("episodeEndSongs", () => {
  const songs = [songStat("a", { plays: 5 }), songStat("b", { plays: 9 }), songStat("c")];
  const ends = [
    { recording: "a", opened: 3, closed: 0 },
    { recording: "b", opened: 3, closed: 2 },
    { recording: "c", opened: 1, closed: 4 },
    { recording: "gone", opened: 8, closed: 8 },
  ];

  it("ranks songs by how often they opened, then by plays, leaving out one-offs", () => {
    expect(episodeEndSongs(ends, songs, "opened")).toEqual([
      { song: songs[1], count: 3 },
      { song: songs[0], count: 3 },
    ]);
    expect(titles(episodeEndSongs(ends, songs, "closed"))).toEqual(["c", "b"]);
  });

  it("keeps only the songs the filters keep", () => {
    expect(titles(episodeEndSongs(ends, [songs[2] ?? songStat("x")], "closed"))).toEqual(["c"]);
    expect(episodeEndSongs(ends, [], "opened")).toEqual([]);
  });
});

describe("streaks", () => {
  const inRange = episodesOn("2026-01-01", "2026-01-08", "2026-01-15", "2026-01-22", "2026-01-29");
  const songs = [songStat("a"), songStat("b"), songStat("c")];

  it("finds each song's longest run of episodes in a row, longest first", () => {
    const links = [
      ...[1, 2, 4, 5].map((episode) => link("a", episode)),
      ...[2, 3, 4].map((episode) => link("b", episode)),
      ...[1, 3, 5].map((episode) => link("c", episode)),
    ];
    expect(streaks(links, inRange, songs)).toEqual([
      { song: songs[1], episodes: 3, first: "2026-01-08", last: "2026-01-22" },
      // Of two equal runs, the latest.
      { song: songs[0], episodes: 2, first: "2026-01-22", last: "2026-01-29" },
    ]);
  });

  it("never joins episodes another one aired between, as when episodes are picked", () => {
    const picked = [link("a", 1), link("a", 3)];
    expect(streaks(picked, inRange, songs)).toEqual([]);
  });

  it("keeps only the songs the filters keep, and needs two episodes", () => {
    const links = [link("a", 1), link("a", 2), link("b", 1)];
    expect(titles(streaks(links, inRange, [songs[1] ?? songStat("x")]))).toEqual([]);
    expect(streaks(links, episodesOn("2026-01-01"), songs)).toEqual([]);
  });
});

describe("newcomers", () => {
  it("counts songs by the month they first aired, empty months between included", () => {
    const songs = [
      songStat("a", { firstAired: "2025-11-07" }),
      songStat("b", { firstAired: "2025-11-21" }),
      songStat("c", { firstAired: "2026-02-13" }),
    ];
    expect(newcomers(songs)).toEqual([
      { month: "2025-11", songs: 2 },
      { month: "2025-12", songs: 0 },
      { month: "2026-01", songs: 0 },
      { month: "2026-02", songs: 1 },
    ]);
    expect(newcomers([])).toEqual([]);
  });

  it("leaves out songs that first aired before the range or the picked episodes", () => {
    const inRange = [
      songStat("a", { recording: "a", firstAired: "2026-01-09" }),
      songStat("b", { recording: "b", firstAired: "2026-02-13" }),
    ];
    const firstEver = new Map([
      ["a", "2025-11-07"],
      ["b", "2026-02-13"],
    ]);
    expect(newcomers(inRange, firstEver)).toEqual([{ month: "2026-02", songs: 1 }]);
  });
});

describe("agesByYear", () => {
  const inRange = episodesOn("2025-06-01", "2026-03-01", "2026-04-01");

  it("gives each year the age half its dated airings were older than", () => {
    const songs = [
      songStat("old", { firstReleased: "1976-11-12" }),
      songStat("new", { firstReleased: "2019" }),
      songStat("undated"),
    ];
    const links = [
      link("old", 1),
      link("new", 1, 2),
      link("undated", 1, 5),
      link("old", 2),
      link("old", 3),
      link("new", 3),
    ];
    expect(agesByYear(links, inRange, songs)).toEqual([
      { year: 2025, age: 6 },
      { year: 2026, age: 50 },
    ]);
  });

  it("leaves out years with no dated airing, and never counts a song younger than new", () => {
    const songs = [songStat("later", { firstReleased: "2027" }), songStat("undated")];
    expect(agesByYear([link("later", 2), link("undated", 1)], inRange, songs)).toEqual([
      { year: 2026, age: 0 },
    ]);
  });
});
