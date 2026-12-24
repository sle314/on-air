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
  imageUrl: "https://images.example/band.jpg",
};

const concert: BandConcert = {
  id: 9,
  date: "2025-04-12",
  dayOrder: 0,
  venue: "Hall",
  city: "Town",
  country: null,
  cityId: 1,
  tour: "Big Tour",
  songs: 3,
  seriesId: 4,
  bandName: "The Band",
  artistSlug: "the-band",
  imageUrl: "https://images.example/band.jpg",
};

describe("liveIndexPageView", () => {
  it("shows each band with its photo, linking its page", () => {
    const view = liveIndexPageView({ bands: [band], t, tc });
    expect(view.empty).toBe(false);
    expect(view.bandRows[0]).toMatchObject({
      href: "/artists/the-band",
      title: "The Band",
      image: "https://images.example/band.jpg",
      portrait: true,
    });
    expect(view.bandRows[0]?.detail).toContain('units.concerts {"count":2}');
  });

  it("gives each concert its band's photo and link before its place and tour", () => {
    const row = liveIndexPageView({ bands: [band], t, tc }).concerts.toRow(concert);
    expect(row).toMatchObject({
      href: "/artists/the-band/live/9-2025-04-12-town",
      artists: [{ href: "/artists/the-band", name: "The Band" }],
      detail: "Hall, Town · Big Tour",
      image: "https://images.example/band.jpg",
      portrait: true,
    });
  });

  it("offers a band picker only with several bands, and keeps to a band it knows", () => {
    expect(liveIndexPageView({ bands: [band], t, tc }).bandPicker).toBeNull();
    const other = { ...band, id: 5, name: "Other Band", artistSlug: "other-band" };
    const view = liveIndexPageView({ bands: [band, other], t, tc });
    expect(view.bandPicker?.options).toEqual([
      { value: "4", text: "The Band" },
      { value: "5", text: "Other Band" },
    ]);
    expect(view.concerts.bandOf({ band: "5" })).toBe(5);
    expect(view.concerts.bandOf({ band: "99" })).toBeUndefined();
    expect(view.concerts.bandOf({})).toBeUndefined();
  });

  it("says so when no band is loaded", () => {
    expect(liveIndexPageView({ bands: [], t, tc }).empty).toBe(true);
  });
});
