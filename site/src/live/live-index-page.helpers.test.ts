import { describe, expect, it } from "vitest";
import { liveIndexPageView } from "@/live/live-index-page.helpers";
import type { BandConcert, LiveSeries } from "@/live/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const band: LiveSeries = {
  id: 4,
  name: "The Band",
  artistSlug: "the-band",
  concerts: 2,
  known: 1,
  songs: 3,
  firstDate: "2024-01-01",
  lastDate: "2025-04-12",
};

const concert: BandConcert = {
  id: 9,
  date: "2025-04-12",
  dayOrder: 0,
  venue: "Hall",
  city: "Town",
  country: null,
  tour: null,
  songs: 3,
  bandName: "The Band",
  artistSlug: "the-band",
};

describe("liveIndexPageView", () => {
  it("links each band to its page and names the band of each latest concert", () => {
    const view = liveIndexPageView({ bands: [band], concerts: [concert], t, tc });
    expect(view.empty).toBe(false);
    expect(view.bandRows[0]).toMatchObject({ href: "/artists/the-band", title: "The Band" });
    expect(view.bandRows[0]?.detail).toContain('units.concerts {"count":2}');
    expect(view.concertRows[0]).toMatchObject({
      href: "/artists/the-band/live/9-2025-04-12-town",
      detail: "The Band · Hall, Town",
    });
  });

  it("says so when no band is loaded", () => {
    expect(liveIndexPageView({ bands: [], concerts: [], t, tc }).empty).toBe(true);
  });
});
