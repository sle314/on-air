import { describe, expect, it } from "vitest";
import { openTabLinks } from "@/shared/segment-tabs.helpers";

describe("openTabLinks", () => {
  const tabs = [
    { segment: null, href: "/shows/x", text: "Overview" },
    { segment: "songs", href: "/shows/x/songs", text: "Songs" },
  ];

  it("marks the open segment's tab, the overview's when none is open", () => {
    expect(openTabLinks(tabs, "songs").map((tab) => tab.current)).toEqual([false, true]);
    expect(openTabLinks(tabs, null)).toEqual([
      { href: "/shows/x", text: "Overview", current: true },
      { href: "/shows/x/songs", text: "Songs", current: false },
    ]);
  });

  it("keeps a tab open on its own sub-pages", () => {
    const own = [
      { segment: null, within: ["highlights"], href: "/me", text: "Concerts" },
      { segment: "favorites", href: "/me/favorites", text: "Favorites" },
    ];
    expect(openTabLinks(own, "highlights").map((tab) => tab.current)).toEqual([true, false]);
  });
});
