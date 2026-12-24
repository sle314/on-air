import { describe, expect, it } from "vitest";
import { keptConcerts } from "@/live/concert-filters.helpers";
import type { ConcertSummary } from "@/live/queries";

const concert = (id: number, date: string): ConcertSummary => ({
  id,
  date,
  dayOrder: 0,
  venue: null,
  city: null,
  country: null,
  tour: null,
  songs: 1,
});

const concerts = [concert(1, "2024-06-01"), concert(2, "2025-04-11"), concert(3, "2025-04-12")];
const ids = (rows: ConcertSummary[]) => rows.map((row) => row.id);

describe("keptConcerts", () => {
  it("keeps every concert with no range", () => {
    expect(ids(keptConcerts(concerts, { from: null, to: null }))).toEqual([1, 2, 3]);
  });

  it("keeps the concerts within a range, both ends included", () => {
    expect(ids(keptConcerts(concerts, { from: "2025-04-11", to: "2025-04-12" }))).toEqual([2, 3]);
    expect(ids(keptConcerts(concerts, { from: "2025-01-01", to: null }))).toEqual([2, 3]);
    expect(ids(keptConcerts(concerts, { from: null, to: "2024-06-01" }))).toEqual([1]);
  });
});
