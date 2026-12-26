import { describe, expect, it } from "vitest";
import { siteNavLinks } from "@/layout/site-nav.helpers";

const labels = {
  home: "Home",
  live: "Live",
  shows: "Radio",
  stats: "Stats",
  incomplete: "Incomplete",
};

const current = (pathname: string) =>
  siteNavLinks(pathname, labels)
    .filter((link) => link.current)
    .map((link) => link.key);

describe("siteNavLinks", () => {
  it("names each page in order, marking the page being read, show pages, episodes under radio", () => {
    expect(siteNavLinks("/", labels).map((link) => [link.key, link.label, link.href])).toEqual([
      ["home", "Home", "/"],
      ["live", "Live", "/live"],
      ["stats", "Stats", "/stats/live"],
      ["shows", "Radio", "/shows"],
      ["incomplete", "Incomplete", "/incomplete"],
    ]);
    expect(current("/")).toEqual(["home"]);
    expect(current("/shows")).toEqual(["shows"]);
    expect(current("/shows/the-show/songs")).toEqual(["shows"]);
    expect(current("/stats/played")).toEqual(["stats"]);
    expect(current("/stats/live")).toEqual(["stats"]);
    expect(current("/episodes/12-2026-12-01")).toEqual(["shows"]);
    expect(current("/incomplete")).toEqual(["incomplete"]);
    expect(current("/live")).toEqual(["live"]);
    expect(current("/songs/1-x")).toEqual([]);
    expect(current("/showsx")).toEqual([]);
  });
});
