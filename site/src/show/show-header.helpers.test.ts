import { describe, expect, it } from "vitest";
import type { ShowSummary } from "@/show/queries";
import { showHeaderView } from "@/show/show-header.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const show: ShowSummary = {
  id: 1,
  slug: "a show",
  name: "A show",
  description: null,
  imageUrl: null,
  listed: 10,
  analysed: 7,
  incomplete: 0,
};

describe("showHeaderView", () => {
  it("names its favorite by its slug", () => {
    expect(showHeaderView(show, t).favorite).toEqual({ kind: "show", ref: "a show" });
  });

  it("adds incomplete episodes to the progress line only when there are any, with a tab per section", () => {
    expect(showHeaderView(show, t)).toMatchObject({
      progress: 'show.progress {"analysed":7,"listed":10}',
      incomplete: null,
    });
    expect(showHeaderView({ ...show, incomplete: 2 }, t).incomplete).toBe(
      ' · show.incomplete {"count":2}',
    );
    expect(showHeaderView(show, t).tabs).toEqual([
      { segment: null, href: "/shows/a%20show", text: "tabs.overview" },
      { segment: "songs", href: "/shows/a%20show/songs", text: "tabs.songs" },
      { segment: "artists", href: "/shows/a%20show/artists", text: "tabs.artists" },
      { segment: "episodes", href: "/shows/a%20show/episodes", text: "tabs.episodes" },
    ]);
  });
});
