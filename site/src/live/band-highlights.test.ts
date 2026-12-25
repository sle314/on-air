import { describe, expect, it } from "vitest";
import {
  closers,
  concertsPerYear,
  countryOf,
  covers,
  debuts,
  debutsPerYear,
  encores,
  gaps,
  longestSetlists,
  mainSetClosers,
  openers,
  places,
  rarities,
  setlistsOf,
  tourDebuts,
  typicalSet,
  venueOf,
} from "@/live/band-highlights";
import type { ConcertSummary, SetlistPlay } from "@/live/queries";
import type { SongStat } from "@/stats/queries";

const song = (recording: string, overrides: Partial<SongStat> = {}): SongStat => ({
  trackId: recording.charCodeAt(0),
  slug: recording,
  title: recording.toUpperCase(),
  artist: "The Band",
  songKey: recording,
  coverUrl: null,
  artists: [],
  edition: null,
  recording,
  countries: [],
  plays: 1,
  episodes: 1,
  firstAired: "2020-01-01",
  lastAired: "2020-01-01",
  firstReleased: null,
  genre: null,
  label: null,
  ...overrides,
});

const songs = [
  song("a", { plays: 4, episodes: 4 }),
  song("b", { plays: 3, episodes: 3 }),
  song("c", { plays: 2, episodes: 2 }),
  song("d", { plays: 1, episodes: 1, lastAired: "2021-05-01" }),
  song("e", { plays: 1, episodes: 1, lastAired: "2019-01-01", artist: "Someone" }),
];

// Four concerts in order: a song letter, upper case when played in an encore.
const shows: [string, string][] = [
  ["2019-01-01", "abE"],
  ["2020-03-01", "baC"],
  ["2020-07-01", "ab"],
  ["2021-05-01", "adbC"],
];
const plays: SetlistPlay[] = shows.flatMap(([date, letters], index) =>
  [...letters].map((letter) => ({
    concert: index + 1,
    date,
    recording: letter.toLowerCase(),
    encore: letter !== letter.toLowerCase(),
  })),
);
const setlists = setlistsOf(plays);
const counts = (found: { song: SongStat; count: number }[]) =>
  found.map(({ song, count }) => [song.recording, count]);

describe("band highlights", () => {
  it("counts what opened and closed concerts, and what ended the main set before an encore", () => {
    expect(counts(openers(setlists, songs))).toEqual([
      ["a", 3],
      ["b", 1],
    ]);
    expect(counts(closers(setlists, songs))).toEqual([
      ["c", 2],
      ["b", 1],
      ["e", 1],
    ]);
    // The third concert had no encore, so it has no main set closer.
    expect(counts(mainSetClosers(setlists, songs))).toEqual([
      ["b", 2],
      ["a", 1],
    ]);
    expect(counts(encores(setlists, songs))).toEqual([
      ["c", 2],
      ["e", 1],
    ]);
  });

  it("builds the typical set: the middle setlist's length of the most played, in usual order", () => {
    // Setlists of 3, 3, 2 and 4 songs: three songs. C, at two concerts, beats D and E at one,
    // and comes last; A usually opens.
    expect(counts(typicalSet(setlists, songs))).toEqual([
      ["a", 4],
      ["b", 4],
      ["c", 2],
    ]);
    expect(typicalSet([], songs)).toEqual([]);
  });

  it("gives each song's first play, the latest first, and how many came each year", () => {
    const found = debuts(setlists, songs);
    expect(found.map((debut) => [debut.song.recording, debut.date])).toEqual([
      ["d", "2021-05-01"],
      ["c", "2020-03-01"],
      ["a", "2019-01-01"],
      ["b", "2019-01-01"],
      ["e", "2019-01-01"],
    ]);
    expect(debutsPerYear(found)).toEqual([
      { year: 2019, count: 3 },
      { year: 2020, count: 1 },
      { year: 2021, count: 1 },
    ]);
  });

  it("gives each song's first play on a tour, but not its very first play", () => {
    const tours = new Map([
      [2, "Spring"],
      [3, "Spring"],
      [4, "Summer"],
    ]);
    const found = tourDebuts(setlists, songs, (concert) => tours.get(concert) ?? null);
    expect(found.map((debut) => [debut.song.recording, debut.tour, debut.concert])).toEqual([
      ["a", "Summer", 4],
      ["b", "Summer", 4],
      ["c", "Summer", 4],
      ["b", "Spring", 2],
      ["a", "Spring", 2],
    ]);
  });

  it("finds each song's longest wait between two concerts it was played at", () => {
    expect(
      gaps(setlists, songs).map((gap) => [gap.song.recording, gap.missed, gap.from, gap.to]),
    ).toEqual([["c", 1, "2020-03-01", "2021-05-01"]]);
  });

  it("lists songs played once, the latest first, and covers by plays", () => {
    expect(rarities(songs).map((found) => found.recording)).toEqual(["d", "e"]);
    expect(covers(songs, (found) => found.artist === "The Band").map((s) => s.recording)).toEqual([
      "e",
    ]);
  });

  it("counts concerts by year, filling the years between, and by place", () => {
    const concert = (overrides: Partial<ConcertSummary>): ConcertSummary => ({
      id: 1,
      date: "2019-01-01",
      dayOrder: 0,
      venue: "Hall",
      city: "Town",
      country: "HR",
      cityId: 1,
      tour: null,
      songs: 0,
      ...overrides,
    });
    const listed = [
      concert({ id: 1, songs: 3 }),
      concert({ id: 2, date: "2021-02-02", venue: "Club", country: "SI", songs: 5 }),
      concert({ id: 3, date: "2021-03-03", venue: null, city: null, country: null }),
    ];
    expect(concertsPerYear(listed)).toEqual([
      { year: 2019, count: 1 },
      { year: 2020, count: 0 },
      { year: 2021, count: 2 },
    ]);
    expect(places(listed, countryOf).map((place) => [place.key, place.concerts])).toEqual([
      ["HR", 1],
      ["SI", 1],
    ]);
    // A venue of the same name in another country is another venue.
    expect(places(listed, venueOf).map((place) => place.name)).toEqual(["Club", "Hall"]);
    expect(longestSetlists(listed).map((found) => found.id)).toEqual([2, 1]);
  });
});
