import { describe, expect, it } from "vitest";
import type { BandConcert, LiveSeries, SetlistPlay } from "@/live/queries";
import { myConcertsView } from "@/marks/my-concerts.helpers";
import type { SongStat } from "@/stats/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const band: LiveSeries = {
  id: 4,
  name: "The Band",
  artistSlug: "the-band",
  concerts: 3,
  known: 3,
  songs: 3,
  firstDate: "2024-01-01",
  lastDate: "2025-06-01",
  imageUrl: null,
};

const song = (recording: string, episodes: number, lastAired: string): SongStat => ({
  trackId: 1,
  slug: recording.toLowerCase(),
  title: recording,
  artist: "The Band",
  songKey: recording,
  coverUrl: null,
  artists: [],
  edition: null,
  recording,
  countries: [],
  plays: episodes,
  episodes,
  firstAired: "2024-01-01",
  lastAired,
  firstReleased: null,
  genre: null,
  label: null,
});

const concert = (id: number, date: string, city: string): BandConcert => ({
  id,
  date,
  dayOrder: 0,
  venue: "Hall",
  city,
  country: "HR",
  tour: null,
  songs: 2,
  seriesId: 4,
  cityId: city === "Split" ? 1 : 2,
  bandName: "The Band",
  artistSlug: "the-band",
  imageUrl: null,
});

const play = (at: number, date: string, recording: string): SetlistPlay => ({
  concert: at,
  date,
  recording,
  encore: false,
});

// Three concerts; the visitor went to the last two.
const plays = [
  play(1, "2024-01-01", "Old"),
  play(2, "2025-01-01", "Old"),
  play(2, "2025-01-01", "New"),
  play(2, "2025-01-01", "Old"),
  play(3, "2025-06-01", "Old"),
  play(3, "2025-06-01", "Once"),
];
const songs = [
  song("Old", 3, "2025-06-01"),
  song("New", 1, "2025-01-01"),
  song("Once", 1, "2025-06-01"),
];
const mine = {
  concerts: [concert(3, "2025-06-01", "Split"), concert(2, "2025-01-01", "Zagreb")],
  bands: [{ band, plays, songs }],
};

const entries = (view: ReturnType<typeof myConcertsView>, key: string) =>
  view.lists.find((list) => list.key === key)?.entries.map((entry) => [entry.name, entry.value]);

describe("myConcertsView", () => {
  const view = myConcertsView({ mine, t, tc });

  it("counts the visitor's concerts, bands, songs and places", () => {
    expect(view.empty).toBe(false);
    expect(view.figures.map((figure) => figure.value)).toEqual(["2", "1", "3", "1", "2"]);
  });

  it("ranks songs by how many of the visitor's concerts they were heard at, once a concert", () => {
    expect(entries(view, "heard")).toEqual([
      ["Old", 'myConcerts.concertCount {"count":2}'],
      ["New", 'myConcerts.concertCount {"count":1}'],
      ["Once", 'myConcerts.concertCount {"count":1}'],
    ]);
  });

  it("finds the debuts and rarities caught, leaving out what came before", () => {
    expect(entries(view, "debuts")).toEqual([
      ["Once", "Jun 1, 2025"],
      ["New", "Jan 1, 2025"],
    ]);
    expect(entries(view, "rarities")).toEqual([
      ["Once", "Jun 1, 2025"],
      ["New", "Jan 1, 2025"],
    ]);
  });

  it("mixes bands' debuts and rarities newest first, a band's first known setlist included", () => {
    const other: LiveSeries = { ...band, id: 5, name: "Other", artistSlug: "other" };
    const otherPlays = [play(7, "2024-03-01", "Start"), play(8, "2025-03-01", "Later")];
    const view = myConcertsView({
      mine: {
        concerts: [
          ...mine.concerts,
          concert(8, "2025-03-01", "Pula"),
          concert(7, "2024-03-01", "Pula"),
        ],
        bands: [
          { band, plays, songs },
          {
            band: other,
            plays: otherPlays,
            songs: [song("Start", 1, "2024-03-01"), song("Later", 1, "2025-03-01")],
          },
        ],
      },
      t,
      tc,
    });
    expect(entries(view, "debuts")?.map(([name]) => name)).toEqual([
      "Once",
      "Later",
      "New",
      "Start",
    ]);
    expect(entries(view, "rarities")?.map(([name]) => name)).toEqual([
      "Once",
      "Later",
      "New",
      "Start",
    ]);
  });

  it("lists every concert as a row to unmark, the latest first", () => {
    expect(view.yours.rows.map((row) => [row.href, row.concert])).toEqual([
      [
        "/artists/the-band/live/3-2025-06-01-split",
        { id: 3, name: "The Band, Jun 1, 2025, Hall, Split, Croatia", unmark: true },
      ],
      [
        "/artists/the-band/live/2-2025-01-01-zagreb",
        { id: 2, name: "The Band, Jan 1, 2025, Hall, Zagreb, Croatia", unmark: true },
      ],
    ]);
    expect(view.lists.map((list) => list.key)).not.toContain("yours");
  });

  it("is empty with no concerts marked", () => {
    const none = myConcertsView({ mine: { concerts: [], bands: [] }, t, tc });
    expect(none.empty).toBe(true);
    expect(none.lists.map((list) => list.key)).toEqual([]);
  });
});
