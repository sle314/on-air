import { describe, expect, it } from "vitest";
import { statsRedirect } from "@/stats/stats-redirect";

const redirect = (address: string) => {
  const url = new URL(address, "https://example.com");
  return statsRedirect(url.pathname, url.searchParams);
};

describe("statsRedirect", () => {
  it("sends a show's or band's stats to its own tab, keeping the other filters", () => {
    expect(redirect("/stats?show=sample-show&e=4&genre=Rock")).toBe(
      "/shows/sample-show/highlights?e=4&genre=Rock",
    );
    expect(redirect("/stats/played?show=sample-show")).toBe("/shows/sample-show/highlights/played");
    expect(redirect("/stats/live?band=the-band&tour=2")).toBe(
      "/artists/the-band/highlights?tour=2",
    );
    expect(redirect("/stats/live/played?band=the-band")).toBe(
      "/artists/the-band/highlights/played",
    );
  });

  it("leaves the pickers be, and sends a most played page with nothing picked to its picker", () => {
    expect(redirect("/stats")).toBeNull();
    expect(redirect("/stats/live")).toBeNull();
    expect(redirect("/stats/played?from=2026-01-01")).toBe("/stats");
    expect(redirect("/stats/live/played")).toBe("/stats/live");
    expect(redirect("/shows/sample-show")).toBeNull();
  });
});
