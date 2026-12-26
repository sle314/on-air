import { describe, expect, it } from "vitest";
import { showHeaderView } from "@/show/show-header.helpers";
import { showSummary } from "@/testing/radio-rows";
import { t } from "@/testing/translate";

const show = showSummary();

describe("showHeaderView", () => {
  it("fills in progress and a tab per section", () => {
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
      { segment: "highlights", href: "/shows/a%20show/highlights", text: "tabs.highlights" },
    ]);
  });
});
