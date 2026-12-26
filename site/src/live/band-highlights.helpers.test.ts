import { describe, expect, it } from "vitest";
import { bandHighlightsView } from "@/live/band-highlights.helpers";
import type { ConcertSummary, SetlistPlay } from "@/live/queries";
import { bandAlbum, concertSummary, liveSeries } from "@/testing/live-rows";
import { songStat } from "@/testing/stats-rows";
import { t, tc } from "@/testing/translate";

const band = liveSeries({
  concerts: 2,
  known: 1,
  songs: 2,
  firstDate: "2024-01-01",
  lastDate: "2025-01-01",
});

const song = (recording: string, artist: string) =>
  songStat(recording, {
    slug: `${recording}-slug`,
    artist,
    firstAired: "2025-01-01",
    lastAired: "2025-01-01",
  });

const concert = (overrides: Partial<ConcertSummary>) =>
  concertSummary({ venue: "Hall", city: "Town", country: "HR", cityId: 1, songs: 2, ...overrides });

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
    albums: [
      bandAlbum({
        title: "Debut",
        kind: "ep",
        released: "2019-03-01",
        songs: [
          { title: "Own", recordings: ["Own"] },
          // Played at another concert, out of these, so not counted here.
          { title: "Elsewhere", recordings: ["Elsewhere"] },
          { title: "Never", recordings: [] },
        ],
      }),
    ],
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

  it("links songs under the band, opens the concerts each counts, names a cover's artist, and leaves out lists with nothing", () => {
    const openers = view.lists.find((list) => list.key === "openers");
    expect(openers?.entries).toEqual([
      {
        key: "Own",
        href: "/songs/Own-slug?band=the-band",
        name: "Own",
        detail: undefined,
        value: 'bandHighlights.share {"count":1,"share":1,"under":"no"}',
        opens: {
          title: 'bandHighlights.open.opened {"song":"Own"}',
          subject: { panel: "slot", rec: "Own", slot: "opened" },
        },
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
      "albums",
      "longest",
      "cities",
    ]);
  });

  it("counts each album's songs played at these concerts", () => {
    expect(view.lists.find((list) => list.key === "albums")?.entries).toEqual([
      {
        key: "1",
        href: null,
        name: "Debut",
        detail: "2019 · bandHighlights.ep",
        value:
          'bandHighlights.albumPlayed {"played":1,"total":3,"share":0.3333333333333333,"under":"no"}',
      },
    ]);
  });

  it("says when there is nothing to count", () => {
    const none = bandHighlightsView({
      band,
      plays: [],
      songs: [],
      concerts: [],
      albums: [],
      t,
      tc,
    });
    expect(none.empty).toBe(true);
  });
});
