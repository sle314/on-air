import { describe, expect, it } from "vitest";
import { airDate } from "@/i18n/format";
import {
  bandStatsHref,
  bandStatsQuery,
  bandStatsView,
  keptBandData,
} from "@/live/band-stats.helpers";
import { concertSummary } from "@/testing/live-rows";
import { songStat } from "@/testing/stats-rows";
import { english, englishCountries } from "@/testing/translate";

const tours = [
  { id: 7, name: "Sample Tour", concerts: 1, firstDate: "2025-04-12", lastDate: "2025-04-12" },
];
const concerts = [
  concertSummary({ id: 1, date: "2024-06-01", country: "GB", songs: 2 }),
  concertSummary({ id: 2, date: "2025-04-12", country: "RS", songs: 1 }),
];
const plays = [
  { concert: 1, date: "2024-06-01", recording: "a", encore: false },
  { concert: 1, date: "2024-06-01", recording: "b", encore: false },
  { concert: 2, date: "2025-04-12", recording: "a", encore: false },
];
const songs = [
  songStat("A", { recording: "a", plays: 2 }),
  songStat("B", { recording: "b", plays: 1 }),
];

describe("band stats", () => {
  it("keeps the concerts of the countries asked for and counts their songs again", () => {
    const query = bandStatsQuery({ country: "RS" }, tours);
    const kept = keptBandData({ concerts, plays, songs }, query);
    expect(kept.concerts.map((concert) => concert.id)).toEqual([2]);
    expect(kept.songs.map((song) => [song.recording, song.plays])).toEqual([["a", 1]]);
  });

  it("shows each filter in use as a chip that drops it, keeping the band", () => {
    const raw = { tour: "7", from: "2025-01-01", country: "RS" };
    const query = bandStatsQuery(raw, tours);
    const kept = keptBandData({ concerts, plays, songs }, query).concerts;
    const view = bandStatsView({
      base: "/stats/live",
      band: "the-band",
      artistSlug: "the-band",
      query,
      tours,
      all: concerts,
      kept,
      known: kept.length,
      tabs: null,
      t: english,
      tc: englishCountries,
    });
    expect(view.applied.filters.map((filter) => [filter.text, filter.removeHref])).toEqual([
      ["Tour Sample Tour", "/stats/live?band=the-band&from=2025-01-01&country=RS"],
      [`From ${airDate("2025-01-01")}`, "/stats/live?band=the-band&tour=7&country=RS"],
      ["Only from Serbia", "/stats/live?band=the-band&tour=7&from=2025-01-01"],
    ]);
    expect(view.applied.clearAllHref).toBe(
      bandStatsHref("/stats/live", "the-band", bandStatsQuery({}, tours)),
    );
    expect(view.counted).toBe("Counted from 1 concert, 1 with a known setlist");
  });
});
