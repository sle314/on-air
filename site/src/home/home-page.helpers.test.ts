import { describe, expect, it } from "vitest";
import { homePageView } from "@/home/home-page.helpers";
import { liveSeries } from "@/testing/live-rows";
import { songStat } from "@/testing/stats-rows";
import { english, englishCountries } from "@/testing/translate";

const totals = { concerts: 1200, bands: 2, liveSongs: 1, shows: 1, episodes: 3, radioSongs: 4 };

const view = (changes: Partial<Parameters<typeof homePageView>[0]> = {}) =>
  homePageView({
    totals,
    concerts: [],
    bands: [],
    songs: [],
    episodes: [],
    t: english,
    tc: englishCountries,
    ...changes,
  });

describe("homePageView", () => {
  it("leads with concerts and the stats, then the radio, and says how much the site holds", () => {
    expect(view().entries.map((entry) => entry.key)).toEqual(["live", "stats", "radio"]);
    expect(view().totals.slice(0, 3)).toMatchObject([
      { value: "1,200", label: "concerts" },
      { value: "2", label: "bands" },
      { value: "1", label: "song played live" },
    ]);
  });

  it("shows the radio's five most aired songs and the eight bands that played last", () => {
    const songs = ["a", "b", "c", "d", "e", "f"].map((title, index) =>
      songStat(title, { plays: index }),
    );
    expect(view({ songs }).songs.map((row) => row.title)).toEqual(["f", "e", "d", "c", "b"]);
    const bands = Array.from({ length: 10 }, (_, index) =>
      liveSeries({ id: index, name: `Band ${index}`, artistSlug: `band-${index}` }),
    );
    expect(view({ bands }).bands.map((tile) => tile.name)).toHaveLength(8);
  });
});
