import { describe, expect, it } from "vitest";
import { showHighlightsHref, showHighlightsRequest } from "@/show/show-highlights.helpers";
import { parseStatsQuery } from "@/stats/stats-query";
import { showSummary } from "@/testing/radio-rows";

const show = showSummary({ slug: "sample-show" });

describe("a show's Highlights tab", () => {
  it("reads only its own filters and keeps its links on the tab", () => {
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
      genres: [],
      search: null,
    });
    expect(showHighlightsHref(show)({ ...query, from: null })).toBe(
      "/shows/sample-show/highlights?country=HR&country=RS",
    );
  });
});
