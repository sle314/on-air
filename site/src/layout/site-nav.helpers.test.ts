import { describe, expect, it } from "vitest";
import { siteNavLinks } from "@/layout/site-nav.helpers";

const labels = {
  home: "Home",
  shows: "Shows",
  stats: "Stats",
  live: "Live",
  incomplete: "Incomplete",
};

const current = (pathname: string) =>
  siteNavLinks(pathname, labels)
    .filter((link) => link.current)
    .map((link) => link.key);

const hrefs = (pathname: string) => siteNavLinks(pathname, labels).map((link) => link.href);

describe("siteNavLinks", () => {
  it("names each page in order, marking the page being read, a show's pages under shows", () => {
    expect(siteNavLinks("/", labels).map((link) => [link.key, link.label])).toEqual([
      ["home", "Home"],
      ["shows", "Shows"],
      ["stats", "Stats"],
      ["live", "Live"],
      ["incomplete", "Incomplete"],
    ]);
    expect(current("/")).toEqual(["home"]);
    expect(current("/shows")).toEqual(["shows"]);
    expect(current("/shows/the-show/songs")).toEqual(["shows"]);
    expect(current("/stats/played")).toEqual(["stats"]);
    expect(current("/incomplete")).toEqual(["incomplete"]);
    expect(current("/live")).toEqual(["live"]);
    expect(current("/songs/1-x")).toEqual([]);
    expect(current("/showsx")).toEqual([]);
  });

  it("opens stats for the show whose pages are being read", () => {
    expect(hrefs("/")).toEqual(["/", "/shows", "/stats", "/live", "/incomplete"]);
    expect(hrefs("/shows/the-show/songs")).toEqual([
      "/",
      "/shows",
      "/stats?show=the-show",
      "/live",
      "/incomplete",
    ]);
    expect(
      siteNavLinks(`/shows/${encodeURIComponent("цеца")}`, labels).find(
        (link) => link.key === "stats",
      )?.href,
    ).toBe(`/stats?show=${encodeURIComponent("цеца")}`);
  });
});
