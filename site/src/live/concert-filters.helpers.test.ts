import { describe, expect, it } from "vitest";
import { concertPickersView, keptConcerts, setlistToggle } from "@/live/concert-filters.helpers";
import type { ConcertSummary } from "@/live/queries";

const concert = (id: number, date: string, cityId: number | null = 1): ConcertSummary => ({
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

const concerts = [
  concert(1, "2024-06-01", 2),
  concert(2, "2025-04-11"),
  concert(3, "2025-04-12"),
  concert(4, "2025-05-01", null),
];
const ANY = { from: null, to: null };
const ids = (rows: ConcertSummary[]) => rows.map((row) => row.id);

describe("keptConcerts", () => {
  it("keeps the concerts within a range, both ends included", () => {
    expect(ids(keptConcerts(concerts, { from: "2025-04-11", to: "2025-04-12" }))).toEqual([2, 3]);
    expect(ids(keptConcerts(concerts, { from: "2025-01-01", to: "2025-04-30" }))).toEqual([2, 3]);
    expect(ids(keptConcerts(concerts, { from: null, to: "2024-06-01" }))).toEqual([1]);
  });

  it("keeps the concerts with a known setlist when asked", () => {
    const unknown = { ...concert(5, "2025-06-01"), songs: 0 };
    expect(ids(keptConcerts([...concerts, unknown], ANY, { known: true }))).toEqual([1, 2, 3, 4]);
    expect(ids(keptConcerts([...concerts, unknown], ANY))).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the concerts in the town picked, leaving out those in no known town", () => {
    expect(ids(keptConcerts(concerts, ANY, { cityId: 1 }))).toEqual([2, 3]);
    expect(ids(keptConcerts(concerts, { from: "2025-04-12", to: null }, { cityId: 1 }))).toEqual([
      3,
    ]);
  });
});

describe("concertPickersView", () => {
  const t = (key: string) => key;
  const setlist = setlistToggle({ known: 1, concerts: 2 }, t);

  it("offers the went-to filter after the page's own, to a signed-in visitor only", () => {
    expect(concertPickersView(setlist, true, t).map((choice) => choice.param)).toEqual([
      "setlist",
      "went",
    ]);
    expect(concertPickersView(setlist, false, t)).toEqual([setlist]);
    expect(concertPickersView(null, true, t)).toMatchObject([
      { param: "went", value: "1", askText: "live.wentOnly", offered: true },
    ]);
  });
});
