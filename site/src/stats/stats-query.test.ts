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
      labels: [],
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
      labels: [],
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

  it("reads genres and labels, and release years only when whole", () => {
    expect(
      parseStatsQuery({
        genre: ["Rock", " Jazz ", "Rock", ""],
        label: "EMI",
        rfrom: "1989",
        rto: "1970",
      }),
    ).toMatchObject({
      genres: ["Jazz", "Rock"],
      labels: ["EMI"],
      releasedFrom: 1970,
      releasedTo: 1989,
    });
    expect(parseStatsQuery({ rfrom: "198", rto: "soon" })).toMatchObject({
      releasedFrom: null,
      releasedTo: null,
    });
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

  it("keeps genres, labels and release years", () => {
    expect(
      statsHref({ show: "x", genres: ["Jazz"], labels: ["EMI", "Mute"], releasedFrom: 1970 }),
    ).toBe("/stats?show=x&genre=Jazz&label=EMI&label=Mute&rfrom=1970");
  });

  it("keeps the picked artist and song only on the highlights tab", () => {
    const query = { show: "x", artist: "Azra", song: "Balkan – Azra" };
    expect(statsHref(query, "highlights")).toBe(
      "/stats/highlights?show=x&artist=Azra&song=Balkan+%E2%80%93+Azra",
    );
    expect(statsHref(query)).toBe("/stats?show=x");
    expect(parseStatsQuery({ artist: "  Azra ", song: "  " })).toMatchObject({
      artist: "Azra",
      song: null,
      genres: [],
      labels: [],
      releasedFrom: null,
      releasedTo: null,
    });
  });
});
