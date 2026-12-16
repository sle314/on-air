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
      focus: null,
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
      focus: null,
    });
  });

  it("reads the countries the lists keep", () => {
    expect(parseStatsQuery({ country: ["US", "GB", "x"], except: "1" })).toMatchObject({
      countries: ["GB", "US"],
      except: true,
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

  it("keeps the picked artist or song only on the highlights tab", () => {
    const query = { show: "x", focus: "Azra" };
    expect(statsHref(query, "highlights")).toBe("/stats/highlights?show=x&focus=Azra");
    expect(statsHref(query)).toBe("/stats?show=x");
    expect(parseStatsQuery({ focus: "  Azra " }).focus).toBe("Azra");
    expect(parseStatsQuery({ focus: "  " }).focus).toBeNull();
  });
});
