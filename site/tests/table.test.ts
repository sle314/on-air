import { describe, expect, it } from "vitest";
import type { ShowArtist, ShowSong } from "@/db/queries/stats";
import {
  ARTIST_TABLE,
  EPISODE_TABLE,
  isRanking,
  letterOf,
  pageNumbers,
  parseTable,
  SONG_TABLE,
  type TableState,
  tableHref,
  tablePage,
} from "@/lib/table";

const artist = (id: number, nameKey: string, plays = 1, lastAired = "2026-01-01"): ShowArtist => ({
  id,
  name: nameKey,
  nameKey,
  plays,
  songs: 1,
  lastAired,
});

const song = (
  trackId: number,
  songKey: string,
  credited: string[] = [],
  plays = 1,
  lastAired = "2026-01-01",
): ShowSong => ({
  trackId,
  title: songKey,
  artist: songKey,
  songKey,
  coverUrl: null,
  artists: credited.map((nameKey, index) => ({ id: index + 1, name: nameKey, nameKey })),
  plays,
  episodes: 1,
  lastAired,
});

const state = <Sort extends string>(sort: Sort, change: Partial<TableState<Sort>> = {}) => ({
  sort,
  letter: null,
  page: 1,
  size: 20 as const,
  ...change,
});

const ids = (rows: ShowArtist[]) => rows.map((row) => row.id);

describe("letterOf", () => {
  it("files a–z under their letter and everything else under #", () => {
    expect(letterOf("abba")).toBe("a");
    expect(letterOf("2pac")).toBe("#");
    expect(letterOf("")).toBe("#");
    expect(letterOf("цеца")).toBe("#");
  });
});

describe("parseTable", () => {
  it("reads a valid state", () => {
    expect(parseTable({ sort: "name", letter: "#", page: "3" }, ARTIST_TABLE)).toEqual({
      sort: "name",
      letter: "#",
      page: 3,
      size: 20,
    });
  });

  it("falls back to defaults for anything unknown", () => {
    for (const raw of [
      { sort: "nope", letter: "ab", page: "0" },
      { sort: ["x", "name"], letter: "A", page: "-1" },
      { page: "2.5" },
      { page: "9999999" },
      { size: "30" },
      { size: ["", "50"] },
    ]) {
      expect(parseTable(raw, ARTIST_TABLE)).toEqual({
        sort: "plays",
        letter: null,
        page: 1,
        size: 20,
      });
    }
  });

  it("takes the first of repeated values", () => {
    expect(parseTable({ sort: ["name", "recent"] }, ARTIST_TABLE).sort).toBe("name");
  });
});

describe("tablePage", () => {
  const artists = [
    artist(1, "zz top", 5, "2026-01-01"),
    artist(2, "abba", 5, "2026-01-01"),
    artist(3, "2pac", 5, "2026-02-01"),
    artist(4, "", 9, "2025-01-01"),
    artist(5, "бијело дугме", 1, "2026-03-01"),
    artist(6, "abba", 5, "2026-01-01"),
  ];

  it("breaks ties fully for every sort", () => {
    expect(ids(tablePage(artists, state("plays"), ARTIST_TABLE).rows)).toEqual([4, 3, 2, 6, 1, 5]);
    expect(ids(tablePage(artists, state("recent"), ARTIST_TABLE).rows)).toEqual([5, 3, 2, 6, 1, 4]);
  });

  it("sorts A–Z with the # rows together after z", () => {
    expect(ids(tablePage(artists, state("name"), ARTIST_TABLE).rows)).toEqual([2, 6, 1, 4, 3, 5]);
  });

  it("filters by letter, offering every letter that has rows", () => {
    const page = tablePage(artists, state("name", { letter: "#" }), ARTIST_TABLE);
    expect(ids(page.rows)).toEqual([4, 3, 5]);
    expect(page.letters).toEqual(["a", "z", "#"]);
    expect(page.total).toBe(3);
  });

  it("pages, clamping past the end and numbering from the first row shown", () => {
    const many = Array.from({ length: 120 }, (_, index) => artist(index + 1, `a${index}`));
    const second = tablePage(many, state("plays", { page: 2 }), ARTIST_TABLE);
    expect(second).toMatchObject({ page: 2, pages: 6, start: 21, total: 120 });
    expect(second.rows).toHaveLength(20);
    expect(tablePage(many, state("plays", { page: 9 }), ARTIST_TABLE)).toMatchObject({
      page: 6,
      start: 101,
    });
    const larger = tablePage(many, state("plays", { page: 2, size: 50 }), ARTIST_TABLE);
    expect(larger).toMatchObject({ pages: 3, start: 51 });
    expect(larger.rows).toHaveLength(50);
  });

  it("tells an empty table from a letter with nothing under it", () => {
    expect(tablePage([], state("plays"), ARTIST_TABLE)).toMatchObject({
      empty: true,
      pages: 1,
      page: 1,
    });
    const none = tablePage(artists, state("plays", { letter: "q" }), ARTIST_TABLE);
    expect(none).toMatchObject({ empty: false, total: 0, pages: 1, rows: [] });
  });

  it("files a song under the first artist its row links, else its credit text", () => {
    const songs = [
      song(1, "ceca|kukavica", ["svetlana raznatovic"]),
      song(2, "abba|sos"),
      song(3, "!!!|me and giuliani", [""]),
    ];
    const byLetter = (letter: "s" | "c" | "a" | "#") =>
      tablePage(songs, state("plays", { letter }), SONG_TABLE).rows.map((row) => row.trackId);
    expect(byLetter("s")).toEqual([1]);
    expect(byLetter("c")).toEqual([]);
    expect(byLetter("a")).toEqual([2]);
    expect(byLetter("#")).toEqual([3]);
    const recent = [song(4, "a|old", [], 9, "2025-01-01"), song(5, "a|new", [], 1, "2026-02-01")];
    expect(tablePage(recent, state("recent"), SONG_TABLE).rows.map((row) => row.trackId)).toEqual([
      5, 4,
    ]);
    const byArtist = tablePage(songs, state("artist"), SONG_TABLE).rows;
    expect(byArtist.map((row) => row.trackId)).toEqual([2, 1, 3]);
  });
});

describe("tableHref", () => {
  const current = state("recent" as const, { letter: "a", page: 3 });

  it("keeps defaults out of the address", () => {
    expect(tableHref("/x", state("plays"), {}, ARTIST_TABLE)).toBe("/x");
  });

  it("starts a new sort or letter at page 1 and keeps the rest", () => {
    expect(tableHref("/x", current, { sort: "name" }, ARTIST_TABLE)).toBe("/x?sort=name&letter=a");
    expect(tableHref("/x", current, { letter: null }, ARTIST_TABLE)).toBe("/x?sort=recent");
    expect(tableHref("/x", current, { page: 4 }, ARTIST_TABLE)).toBe(
      "/x?sort=recent&letter=a&page=4",
    );
    expect(tableHref("/x", current, { size: 50 }, ARTIST_TABLE)).toBe(
      "/x?sort=recent&letter=a&size=50",
    );
    expect(tableHref("/x", { ...current, size: 100 }, { page: 2 }, ARTIST_TABLE)).toBe(
      "/x?sort=recent&letter=a&page=2&size=100",
    );
  });

  it("encodes # so it isn't read as a fragment", () => {
    const href = tableHref("/x", state("plays"), { letter: "#" }, ARTIST_TABLE);
    expect(href).toBe("/x?letter=%23");
    const query = new URLSearchParams(href.split("?")[1]);
    expect(parseTable(Object.fromEntries(query), ARTIST_TABLE).letter).toBe("#");
  });
});

describe("isRanking", () => {
  it("numbers rows only in the default order across every letter", () => {
    expect(isRanking(state("plays"), ARTIST_TABLE)).toBe(true);
    expect(isRanking(state("name"), ARTIST_TABLE)).toBe(false);
    expect(isRanking(state("plays", { letter: "q" }), ARTIST_TABLE)).toBe(false);
  });
});

describe("pageNumbers", () => {
  it("shows the ends and the current page's neighbours, with gaps", () => {
    expect(pageNumbers(1, 1)).toEqual([1]);
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageNumbers(10, 10)).toEqual([1, "gap", 9, 10]);
  });
});

describe("episode order", () => {
  const episode = (id: number, airDate: string) =>
    ({ id, airDate }) as Parameters<typeof EPISODE_TABLE.order.newest>[0];
  const episodes = [episode(1, "2026-01-02"), episode(3, "2026-01-09"), episode(2, "2026-01-09")];
  const order = (sort: "newest" | "oldest") =>
    tablePage(episodes, state(sort), EPISODE_TABLE).rows.map((e) => e.id);

  it("keeps same-day episodes in a fixed order both ways", () => {
    expect(order("newest")).toEqual([3, 2, 1]);
    expect(order("oldest")).toEqual([1, 2, 3]);
  });

  it("has no letters and no ranks", () => {
    expect(parseTable({ letter: "a" }, EPISODE_TABLE).letter).toBeNull();
    expect(tablePage(episodes, state("newest"), EPISODE_TABLE).letters).toEqual([]);
    expect(isRanking(state("newest"), EPISODE_TABLE)).toBe(false);
  });
});
