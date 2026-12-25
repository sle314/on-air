import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { artistPageView } from "@/artist/artist-page.helpers";
import type { BandCity, ConcertSummary, LiveSeries, Tour } from "@/live/queries";
import type { DateRange } from "@/shared/date-range";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });

const band: LiveSeries = {
  id: 4,
  name: "The Band",
  artistSlug: "the-band",
  concerts: 3,
  known: 2,
  songs: 10,
  firstDate: "2024-06-01",
  lastDate: "2025-04-12",
  imageUrl: null,
  photo: null,
};
const hub = { slug: "the-band", name: "The Band", radio: undefined, live: band };
const tours: Tour[] = [
  { id: 7, name: "Tour", concerts: 2, firstDate: "2025-04-11", lastDate: "2025-04-12" },
];
const cities: BandCity[] = [
  { id: 1, name: "Sampletown", state: null, country: "HR", concerts: 2 },
  { id: 2, name: "Elsewhere", state: null, country: "SI", concerts: 1 },
];

const concert = (id: number, date: string, cityId: number): ConcertSummary => ({
  id,
  date,
  dayOrder: 0,
  venue: null,
  city: null,
  country: null,
  cityId,
  tour: null,
  songs: 1,
});
const rows = [
  concert(1, "2025-04-12", 1),
  concert(2, "2025-04-11", 1),
  concert(3, "2024-06-01", 2),
];
const ANY: DateRange = { from: null, to: null };

describe("artistPageView", () => {
  it("keeps a band's concerts to the tour and town picked, carrying them, the setlist and the went filter", () => {
    const concerts = artistPageView({ hub, songs: [], tours, cities, t, tc }).concerts;
    expect(concerts?.carry).toEqual(["tour", "city", "setlist", "went"]);
    expect(concerts?.pickers.map((picker) => picker.param)).toEqual(["tour", "city"]);
    expect(concerts?.tourOf({ tour: "7" })).toBe(7);
    expect(concerts?.tourOf({ tour: "8" })).toBeUndefined();
    const ids = (carried: Record<string, string>, range = ANY) =>
      concerts?.narrow(rows, range, carried).map((row) => row.id);
    expect(ids({ city: "2" })).toEqual([3]);
    expect(ids({ city: "1" }, { from: "2025-04-12", to: null })).toEqual([1]);
    expect(ids({ city: "9" })).toEqual([1, 2, 3]);
  });

  it("keeps to concerts with a known setlist when asked, offering it only when it narrows", () => {
    const concerts = artistPageView({ hub, songs: [], tours, cities, t, tc }).concerts;
    expect(concerts?.toggle.label).toBe("Only concerts with a known setlist");
    const unknown = { ...concert(4, "2025-04-10", 1), songs: 0 };
    expect(
      concerts?.narrow([...rows, unknown], ANY, { setlist: "known" }).map((row) => row.id),
    ).toEqual([1, 2, 3]);
    const view = (known: number) =>
      artistPageView({ hub: { ...hub, live: { ...band, known } }, songs: [], tours, t, tc });
    expect(view(3).concerts?.toggle.offered).toBe(false);
    expect(view(0).concerts?.toggle.offered).toBe(false);
    expect(view(2).concerts?.toggle.offered).toBe(true);
  });

  it("offers no town picker for a band seen in one town, nor a tour picker without tours", () => {
    const concerts = artistPageView({
      hub,
      songs: [],
      tours: [],
      cities: cities.slice(0, 1),
      t,
      tc,
    }).concerts;
    expect(concerts?.pickers).toEqual([]);
  });

  it("lists no concerts for an artist only the radio played", () => {
    expect(
      artistPageView({ hub: { ...hub, live: undefined }, songs: [], tours, t, tc }).concerts,
    ).toBeNull();
  });
});
