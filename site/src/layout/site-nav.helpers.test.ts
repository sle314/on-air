import { describe, expect, it } from "vitest";
import { siteNavLinks } from "@/layout/site-nav.helpers";

const labels = { shows: "Shows", stats: "Stats", live: "Live", incomplete: "Incomplete" };

const current = (pathname: string) =>
  siteNavLinks(pathname, labels)
    .filter((link) => link.current)
    .map((link) => link.key);

const hrefs = (pathname: string) => siteNavLinks(pathname, labels).map((link) => link.href);

describe("siteNavLinks", () => {
  it("names each page in order, marking the page being read, a show's pages under shows", () => {
    expect(siteNavLinks("/", labels).map((link) => [link.key, link.label])).toEqual([
      ["shows", "Shows"],
      ["stats", "Stats"],
      ["live", "Live"],
      ["incomplete", "Incomplete"],
    ]);
    expect(current("/")).toEqual(["shows"]);
    expect(current("/shows/the-show/songs")).toEqual(["shows"]);
    expect(current("/stats/highlights")).toEqual(["stats"]);
    expect(current("/incomplete")).toEqual(["incomplete"]);
    expect(current("/live")).toEqual(["live"]);
    expect(current("/songs/1-x")).toEqual([]);
  });

  it("opens stats for the show whose pages are being read", () => {
    expect(hrefs("/")).toEqual(["/", "/stats", "/live", "/incomplete"]);
    expect(hrefs("/shows/the-show/songs")).toEqual([
      "/",
      "/stats?show=the-show",
      "/live",
      "/incomplete",
    ]);
    expect(hrefs(`/shows/${encodeURIComponent("цеца")}`)[1]).toBe(
      `/stats?show=${encodeURIComponent("цеца")}`,
    );
  });
});
