import { describe, expect, it } from "vitest";
import { showHighlightsHref, showHighlightsRequest } from "@/show/show-highlights.helpers";
import { parseStatsQuery } from "@/stats/stats-query";
import { showSummary } from "@/testing/radio-rows";

const show = showSummary({ slug: "sample-show" });

describe("a show's Highlights tab", () => {
  it("reads every stats filter for its own show and keeps its links on the tab", () => {
    const query = parseStatsQuery(
      showHighlightsRequest(show, {
        show: "other-show",
        from: "2026-01-01",
        country: ["HR", "RS"],
        genre: "Rock",
        q: "azra",
      }),
    );
    expect(query).toMatchObject({
      show: "sample-show",
      from: "2026-01-01",
      countries: ["HR", "RS"],
      genres: ["Rock"],
      search: "azra",
    });
    const href = new URL(showHighlightsHref(show)({ ...query, from: null }), "http://x");
    expect(href.pathname).toBe("/shows/sample-show/highlights");
    expect(Object.fromEntries(href.searchParams)).not.toHaveProperty("show");
    expect(href.searchParams.getAll("country")).toEqual(["HR", "RS"]);
    expect(href.searchParams.get("genre")).toBe("Rock");
    expect(href.searchParams.get("q")).toBe("azra");
    expect(href.searchParams.get("from")).toBeNull();
  });
});
