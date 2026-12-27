import { describe, expect, it } from "vitest";
import { parseStatsQuery, statsHref } from "@/stats/stats-query";

const unset = {
  show: null,
  from: null,
  to: null,
  episodes: null,
  countries: [],
  except: false,
  artist: null,
  song: null,
  artistId: null,
  recording: null,
  search: null,
  genres: [],
  releasedFrom: null,
  releasedTo: null,
};

describe("parseStatsQuery", () => {
  it("reads a show, a range given either way round and picked episodes", () => {
    const range = { from: "2026-01-01", to: "2026-06-30" };
    expect(parseStatsQuery({ show: "sample-show", ...range, e: ["9", "10", "3", "9"] })).toEqual({
      ...unset,
      show: "sample-show",
      ...range,
      episodes: [3, 9, 10],
    });
    expect(parseStatsQuery({ from: range.to, to: range.from })).toMatchObject(range);
  });

  it("drops what isn't a real day or id, and treats empty fields as unset", () => {
    expect(
      parseStatsQuery({ show: "", from: "2026-02-30", to: "soon", e: ["0", "x", "-1"] }),
    ).toEqual(unset);
    expect(parseStatsQuery({ q: "  ljubav " }).search).toBe("ljubav");
    expect(parseStatsQuery({ q: "   " }).search).toBeNull();
    expect(parseStatsQuery({ artist: "  Azra ", song: "  " })).toMatchObject({
      artist: "Azra",
      song: null,
    });
    expect(parseStatsQuery({ aid: "0", recording: " " })).toMatchObject({
      artistId: null,
      recording: null,
    });
  });

  it("reads countries, genres, and release years only when whole", () => {
    expect(parseStatsQuery({ country: ["US", "GB", "x"], except: "1" })).toMatchObject({
      countries: ["GB", "US"],
      except: true,
    });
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
});

describe("statsHref", () => {
  it("keeps only what is set, repeating lists, and except only with countries", () => {
    const picked = { show: "x", artist: "Azra", song: "Balkan – Azra" };
    expect([
      statsHref({}),
      statsHref({ show: "sample-show", episodes: [3, 9] }),
      statsHref({ show: "x", countries: ["GB", "US"], except: true }),
      statsHref({ countries: [], except: true }),
      statsHref({ show: "x", genres: ["Jazz", "Rock"], releasedFrom: 1970 }),
      statsHref(picked),
      statsHref(picked, "played"),
      statsHref({ ...picked, artistId: 7, recording: "isrc:X" }),
      statsHref({ show: "x", artistId: 7, recording: "isrc:X" }),
    ]).toEqual([
      // With no show, the page that picks one.
      "/stats",
      "/shows/sample-show/highlights?e=3&e=9",
      "/shows/x/highlights?country=GB&country=US&except=1",
      "/stats",
      "/shows/x/highlights?genre=Jazz&genre=Rock&rfrom=1970",
      "/shows/x/highlights?artist=Azra&song=Balkan+%E2%80%93+Azra",
      "/shows/x/highlights/played?artist=Azra&song=Balkan+%E2%80%93+Azra",
      "/shows/x/highlights?artist=Azra&song=Balkan+%E2%80%93+Azra&aid=7&recording=isrc%3AX",
      // A namesake's id means nothing without the name it picks among.
      "/shows/x/highlights",
    ]);
  });
});
