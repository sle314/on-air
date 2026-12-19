import { describe, expect, it } from "vitest";
import { seasonalSongs, widestInCountries, widestInYears } from "@/stats/episode-highlights";
import type { ScopeEpisode } from "@/stats/queries";
import { songStat } from "@/testing/stats-rows";

const episode = (id: number, airDate: string): ScopeEpisode => ({
  id,
  title: `Episode ${id}`,
  airDate,
  imageUrl: null,
  durationS: 3600,
  url: "",
  analysed: true,
  incomplete: false,
});
const link = (recording: string, at: number) => ({ recording, episode: at, plays: 1 });
const ids = (found: { episode: ScopeEpisode }[]) => found.map((wide) => wide.episode.id);

describe("widest episodes", () => {
  const old = songStat("old", { firstReleased: "1962", countries: ["RS", "YU"] });
  const mid = songStat("mid", { firstReleased: "1985-04", countries: ["HR", "YU"] });
  const late = songStat("late", { firstReleased: "2024", countries: ["GB"] });
  const undated = songStat("undated", { countries: ["US"] });
  const inRange = [episode(3, "2026-03-01"), episode(2, "2026-02-01"), episode(1, "2026-01-01")];

  it("ranks episodes by the years their songs came out over, newest first among equals", () => {
    const links = [
      link("old", 1),
      link("late", 1),
      link("mid", 2),
      link("late", 2),
      link("old", 3),
      link("late", 3),
      link("undated", 3),
    ];
    const found = widestInYears(links, inRange, [old, mid, late, undated]);
    expect(ids(found)).toEqual([3, 1, 2]);
    expect(found[0]?.years).toEqual({ first: 1962, last: 2024 });
  });

  it("leaves out an episode whose songs all came out in one year, or none", () => {
    const links = [link("late", 1), link("undated", 1)];
    expect(widestInYears(links, inRange, [late, undated])).toEqual([]);
  });

  it("counts today's states only, so Yugoslavia adds no country of its own", () => {
    const links = [link("old", 1), link("mid", 1), link("late", 2), link("undated", 2)];
    const found = widestInCountries(links, inRange, [old, mid, late, undated]);
    expect(found.map((wide) => [wide.episode.id, wide.countries])).toEqual([
      [2, 2],
      [1, 2],
    ]);
    expect(widestInCountries([link("old", 1)], inRange, [old])).toEqual([]);
  });

  it("counts only the songs it is given, as a filter keeps them", () => {
    expect(widestInYears([link("old", 1), link("late", 1)], inRange, [old])).toEqual([]);
  });
});

describe("seasonal songs", () => {
  const decembers = [
    episode(1, "2024-12-20"),
    episode(2, "2025-12-19"),
    episode(3, "2025-12-26"),
    episode(4, "2026-07-01"),
    episode(5, "2026-12-18"),
  ];

  it("finds songs aired mostly in one month, over more than one year", () => {
    const christmas = songStat("christmas", { episodes: 4 });
    const links = [1, 2, 3, 5].map((at) => link("christmas", at));
    expect(seasonalSongs(links, decembers, [christmas])).toEqual([{ song: christmas, month: 12 }]);
  });

  it("needs three episodes, two years and three in four airings in one month", () => {
    const twice = songStat("twice");
    const oneYear = songStat("one year");
    const spread = songStat("spread");
    const links = [
      link("twice", 1),
      link("twice", 2),
      link("one year", 2),
      link("one year", 3),
      link("one year", 1),
      link("spread", 1),
      link("spread", 2),
      link("spread", 4),
    ];
    const inOneYear = [
      episode(1, "2025-12-01"),
      episode(2, "2025-12-08"),
      episode(3, "2025-12-15"),
    ];
    expect(seasonalSongs(links.slice(0, 2), decembers, [twice])).toEqual([]);
    expect(seasonalSongs(links.slice(2, 5), inOneYear, [oneYear])).toEqual([]);
    expect(seasonalSongs(links.slice(5), decembers, [spread])).toEqual([]);
    // One season's run, with a stray airing in another year or over New Year, isn't seasonal.
    const oneSeason = songStat("one season");
    const run = (days: string[]) =>
      seasonalSongs(
        days.map((_, index) => link("one season", index + 1)),
        days.map((day, index) => episode(index + 1, day)),
        [oneSeason],
      );
    expect(run(["2024-12-07", "2024-12-14", "2024-12-21", "2025-06-01"])).toEqual([]);
    expect(run(["2025-12-13", "2025-12-20", "2025-12-27", "2026-01-03"])).toEqual([]);
  });
});
