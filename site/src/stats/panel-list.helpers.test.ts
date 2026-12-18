import { describe, expect, it } from "vitest";
import { panelListView } from "@/stats/panel-list.helpers";

describe("panelListView", () => {
  it("tells songs from episodes", () => {
    const [song, episode] = panelListView([
      { key: "a", kind: "song", href: "/songs/a", text: "Krug" },
      { key: "1", kind: "episode", href: "/episodes/1", text: "Feb 13, 2026" },
    ]);
    expect(song).toEqual({ key: "a", kind: "song", href: "/songs/a", text: "Krug", song: true });
    expect(episode?.song).toBe(false);
  });
});
