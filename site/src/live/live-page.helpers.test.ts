import { describe, expect, it } from "vitest";
import { parseTable, tablePage } from "@/list/table";
import {
  CONCERT_TABLE,
  concertRow,
  concertTableView,
  liveFacts,
  placeOf,
} from "@/live/live-page.helpers";
import type { ConcertSummary, LiveSeries } from "@/live/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const concert: ConcertSummary = {
  id: 7,
  date: "2025-04-12",
  dayOrder: 0,
  venue: "Hall",
  city: "Novi Sad",
  country: "RS",
  cityId: 1,
  tour: "Tour",
  songs: 12,
};

const series: LiveSeries = {
  id: 1,
  name: "The Band",
  artistSlug: "the-band",
  concerts: 3,
  known: 2,
  songs: 40,
  firstDate: "2001-01-01",
  lastDate: "2025-04-12",
  imageUrl: null,
  photo: null,
};

describe("concertRow", () => {
  it("is titled by its date, under the band, with its place, tour and songs", () => {
    expect(concertRow(concert, "the-band", t, tc)).toEqual({
      key: "concert-7",
      href: "/artists/the-band/live/7-2025-04-12-novi-sad",
      title: "Apr 12, 2025",
      detail: "Hall, Novi Sad, Serbia · Tour",
      count: 'units.songs {"count":12}',
      badge: undefined,
      node: { kind: "concert", id: 7 },
      concert: { id: 7, name: "Apr 12, 2025, Hall, Novi Sad, Serbia" },
      favorite: { kind: "concert", ref: 7, name: "Apr 12, 2025, Hall, Novi Sad, Serbia" },
    });
  });

  it("says when a concert's songs aren't known", () => {
    const row = concertRow({ ...concert, songs: 0, tour: null }, "the-band", t, tc);
    expect(row.count).toBeUndefined();
    expect(row.badge).toEqual({ text: "live.setlistUnknown", variant: "outline" });
    // Nothing to open.
    expect(row.node).toBeUndefined();
    expect(row.detail).toBe("Hall, Novi Sad, Serbia");
  });
});

describe("placeOf", () => {
  it("names the parts known", () => {
    expect(placeOf({ venue: null, city: "Austin", state: "Texas", country: "US" }, tc)).toBe(
      "Austin, Texas, United States",
    );
    expect(placeOf({ venue: null, city: null, country: null }, tc)).toBeUndefined();
  });
});

describe("CONCERT_TABLE", () => {
  it("orders two concerts on one date by which was played first", () => {
    const early = { ...concert, id: 9, dayOrder: 0 };
    const late = { ...concert, id: 8, dayOrder: 1 };
    const older = { ...concert, id: 10, date: "2025-04-11" };
    const ids = (sort: string) =>
      tablePage([early, late, older], parseTable({ sort }, CONCERT_TABLE), CONCERT_TABLE).rows.map(
        (row) => row.id,
      );
    expect(ids("newest")).toEqual([8, 9, 10]);
    expect(ids("oldest")).toEqual([10, 9, 8]);
  });
});

describe("liveFacts and concertTableView", () => {
  it("count the concerts, those with known songs and the songs, over their dates", () => {
    expect(liveFacts(series, t)).toBe(
      'units.concerts {"count":3} · live.known {"count":2} · units.songs {"count":40} · ' +
        'live.playedFrom {"first":"Jan 1, 2001","last":"Apr 12, 2025"}',
    );
    expect(liveFacts({ ...series, firstDate: "2025-04-12" }, t)).toContain(
      'live.playedOn {"date":"Apr 12, 2025"}',
    );
    expect(concertTableView(series, t, tc).base).toBe("/artists/the-band");
  });
});
