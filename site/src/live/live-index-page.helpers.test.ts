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
      favorite: { kind: "artist", ref: "the-band", name: "The Band" },
    });
    expect(view.bandRows[0]?.detail).toContain('units.concerts {"count":2}');
  });

  it("titles each concert by its date and band, with the band's photo before its place and tour", () => {
    const row = liveIndexPageView({ bands: [band], t, tc }).concerts.toRow(concert);
    expect(row).toMatchObject({
      href: "/artists/the-band/live/9-2025-04-12-town",
      title: 'live.bandConcert {"date":"Apr 12, 2025","band":"The Band"}',
      detail: "Hall, Town · Big Tour",
      image: "https://images.example/band.jpg",
      portrait: true,
    });
  });

  it("offers a band picker only with several bands, and keeps to a band it knows", () => {
    expect(liveIndexPageView({ bands: [band], t, tc }).concerts.pickers).toEqual([]);
    const other = { ...band, id: 5, name: "Other Band", artistSlug: "other-band" };
    const view = liveIndexPageView({ bands: [band, other], t, tc });
    expect(view.concerts.pickers[0]?.options).toEqual([
      { value: "4", text: "The Band" },
      { value: "5", text: "Other Band" },
    ]);
    expect(view.concerts.bandOf({ band: "5" })).toBe(5);
    expect(view.concerts.bandOf({ band: "99" })).toBeUndefined();
    expect(view.concerts.bandOf({})).toBeUndefined();
  });

  it("keeps every concert to those with a known setlist when asked, carrying it with the band", () => {
    const concerts = liveIndexPageView({ bands: [band], t, tc }).concerts;
    expect(concerts.carry).toEqual(["band", "setlist", "went", "bandpage", "bandsize"]);
    expect(concerts.toggle).toEqual({
      offered: true,
      param: "setlist",
      value: "known",
      askText: "live.knownOnly",
      clearText: "live.everyConcert",
    });
    const unknown = { ...concert, id: 10, songs: 0 };
    const ids = (carried: Record<string, string>) =>
      concerts.narrow([concert, unknown], { from: null, to: null }, carried).map((row) => row.id);
    expect(ids({ setlist: "known" })).toEqual([9]);
    expect(ids({ setlist: "yes" })).toEqual([9, 10]);
  });

  it("offers the setlist link only when it would leave out some concerts but not all", () => {
    const allKnown = { ...band, known: 2 };
    const offered = (bands: LiveSeries[]) =>
      liveIndexPageView({ bands, t, tc }).concerts.toggle.offered;
    expect(offered([allKnown])).toBe(false);
    expect(offered([{ ...band, known: 0 }])).toBe(false);
    expect(offered([band, { ...allKnown, id: 5 }])).toBe(true);
  });

  it("says so when no band is loaded", () => {
    expect(liveIndexPageView({ bands: [], t, tc }).empty).toBe(true);
  });
});
