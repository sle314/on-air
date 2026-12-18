import { describe, expect, it } from "vitest";
import { parseStatsQuery, statsHref } from "@/stats/stats-query";

describe("parseStatsQuery", () => {
  it("reads a show, a range and picked episodes", () => {
    expect(
      parseStatsQuery({
        show: "sample-show",
        from: "2026-01-01",
        to: "2026-06-30",
        e: ["9", "10", "3", "9"],
      }),
    ).toEqual({
      show: "sample-show",
      from: "2026-01-01",
      to: "2026-06-30",
      episodes: [3, 9, 10],
      countries: [],
      except: false,
      artist: null,
      song: null,
      genres: [],
      releasedFrom: null,
      releasedTo: null,
    });
  });

  it("drops what isn't a real day or id, and treats empty fields as unset", () => {
    expect(
      parseStatsQuery({ show: "", from: "2026-02-30", to: "soon", e: ["0", "x", "-1"] }),
    ).toEqual({
      show: null,
      from: null,
      to: null,
      episodes: null,
      countries: [],
      except: false,
      artist: null,
      song: null,
      genres: [],
      releasedFrom: null,
      releasedTo: null,
    });
  });

  it("reads the countries the lists keep", () => {
    expect(parseStatsQuery({ country: ["US", "GB", "x"], except: "1" })).toMatchObject({
      countries: ["GB", "US"],
      except: true,
    });
  });

  it("reads genres, and release years only when whole", () => {
    expect(
      parseStatsQuery({
        genre: ["Rock", " Jazz ", "Rock", ""],
        rfrom: "1989",
        rto: "1970",
      }),
    ).toMatchObject({
      genres: ["Jazz", "Rock"],
      releasedFrom: 1970,
      releasedTo: 1989,
    });
    expect(parseStatsQuery({ rfrom: "198", rto: "soon" })).toMatchObject({
      releasedFrom: null,
      releasedTo: null,
    });
  });

  it("caps what an address can ask for, never failing on it", () => {
    const ids = Array.from({ length: 600 }, (_, index) => String(600 - index));
    expect(parseStatsQuery({ e: ids }).episodes).toEqual(
      Array.from({ length: 500 }, (_, index) => 101 + index),
    );
    expect(parseStatsQuery({ e: ["9007199254740993", "9007199254740991"] }).episodes).toEqual([
      Number.MAX_SAFE_INTEGER,
    ]);
    const long = parseStatsQuery({ artist: "a".repeat(300), song: `${"b".repeat(250)} – x` });
    expect(long.artist).toBe("a".repeat(200));
    expect(long.song).toBe("b".repeat(200));
    const genres = Array.from({ length: 150 }, (_, index) => `g${String(149 - index)}`);
    const kept = parseStatsQuery({ genre: genres }).genres;
    expect(kept).toHaveLength(100);
    expect(kept).toEqual(genres.slice(0, 100).toSorted());
    expect(parseStatsQuery({ genre: [`${"c".repeat(300)}`] }).genres).toEqual(["c".repeat(200)]);
  });

  it("swaps a range given backwards", () => {
    expect(parseStatsQuery({ from: "2026-06-30", to: "2026-01-01" })).toMatchObject({
      from: "2026-01-01",
      to: "2026-06-30",
    });
  });
});

describe("statsHref", () => {
  it("keeps only what is set, repeating picked episodes", () => {
    expect(statsHref({ show: "sample-show", episodes: [3, 9] })).toBe(
      "/stats?show=sample-show&e=3&e=9",
    );
    expect(statsHref({})).toBe("/stats");
  });

  it("keeps the countries, and except only with countries", () => {
    expect(statsHref({ show: "x", countries: ["GB", "US"], except: true })).toBe(
      "/stats?show=x&country=GB&country=US&except=1",
    );
    expect(statsHref({ countries: [], except: true })).toBe("/stats");
  });

  it("keeps genres and release years", () => {
    expect(statsHref({ show: "x", genres: ["Jazz", "Rock"], releasedFrom: 1970 })).toBe(
      "/stats?show=x&genre=Jazz&genre=Rock&rfrom=1970",
    );
  });

  it("keeps the picked artist and song on either tab", () => {
    const query = { show: "x", artist: "Azra", song: "Balkan – Azra" };
    expect(statsHref(query, "highlights")).toBe(
      "/stats/highlights?show=x&artist=Azra&song=Balkan+%E2%80%93+Azra",
    );
    expect(statsHref(query)).toBe("/stats?show=x&artist=Azra&song=Balkan+%E2%80%93+Azra");
    expect(parseStatsQuery({ artist: "  Azra ", song: "  " })).toMatchObject({
      artist: "Azra",
      song: null,
      genres: [],
      releasedFrom: null,
      releasedTo: null,
    });
  });
});
