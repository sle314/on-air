import { describe, expect, it } from "vitest";
import { bandHighlightsView } from "@/live/band-highlights.helpers";
import type { ConcertSummary, LiveSeries, SetlistPlay } from "@/live/queries";
import type { SongStat } from "@/stats/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const band: LiveSeries = {
  id: 4,
  name: "The Band",
  artistSlug: "the-band",
  concerts: 2,
  known: 1,
  songs: 2,
  firstDate: "2024-01-01",
  lastDate: "2025-01-01",
  imageUrl: null,
  photo: null,
};

const song = (recording: string, artist: string): SongStat => ({
  trackId: 1,
  slug: `${recording}-slug`,
  title: recording,
  artist,
  songKey: recording,
  coverUrl: null,
  artists: [],
  edition: null,
  recording,
  countries: [],
  plays: 1,
  episodes: 1,
  firstAired: "2025-01-01",
  lastAired: "2025-01-01",
  firstReleased: null,
  genre: null,
  label: null,
});

const concert = (overrides: Partial<ConcertSummary>): ConcertSummary => ({
  id: 1,
  date: "2025-01-01",
  dayOrder: 0,
  venue: "Hall",
  city: "Town",
  country: "HR",
  cityId: 1,
  tour: null,
  songs: 2,
  ...overrides,
});

const plays: SetlistPlay[] = [
  { concert: 1, date: "2025-01-01", recording: "Own", encore: false },
  { concert: 1, date: "2025-01-01", recording: "Borrowed", encore: false },
];

describe("bandHighlightsView", () => {
  const view = bandHighlightsView({
    band,
    plays,
    songs: [song("Own", "The Band"), song("Borrowed", "Someone")],
    concerts: [concert({}), concert({ id: 2, date: "2024-01-01", city: null, songs: 0 })],
    t,
    tc,
  });

  it("gives the figures, the years filled in, and each country's share of concerts", () => {
    expect(view.empty).toBe(false);
    expect(view.figures.map((figure) => figure.value)).toEqual([
      "2",
      "1",
      "2",
      "1",
      "1",
      "1",
      'bandHighlights.perConcertValue {"count":2}',
    ]);
    expect(view.years.bars.map((bar) => [bar.short, bar.value])).toEqual([
      ["'24", 1],
      ["'25", 1],
    ]);
    expect(view.countries.shares).toEqual([{ key: "HR", name: "Croatia", plays: 2, share: 1 }]);
  });

  it("links songs under the band, names a cover's artist, and leaves out lists with nothing", () => {
    const openers = view.lists.find((list) => list.key === "openers");
    expect(openers?.entries).toEqual([
      {
        key: "Own",
        href: "/artists/the-band/songs/Own-slug",
        name: "Own",
        detail: undefined,
        value: 'bandHighlights.share {"count":1,"share":1,"under":"no"}',
      },
    ]);
    expect(view.lists.find((list) => list.key === "covers")?.entries[0]?.detail).toBe("Someone");
    // No encores, no gaps and no venue played twice.
    expect(view.lists.map((list) => list.key)).toEqual([
      "typical",
      "openers",
      "closers",
      "debuts",
      "rarities",
      "covers",
      "longest",
      "cities",
    ]);
  });

  it("says when there is nothing to count", () => {
    const none = bandHighlightsView({ band, plays: [], songs: [], concerts: [], t, tc });
    expect(none.empty).toBe(true);
  });
});
