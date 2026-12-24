import type { ConcertSummary } from "@/live/queries";
import type { DateRange } from "@/shared/date-range";

/** The concerts a page's filters keep, both ends of the range included. */
export function keptConcerts<Row extends ConcertSummary>(
  rows: Row[],
  range: DateRange,
  { cityId }: { cityId?: number } = {},
): Row[] {
  return rows.filter(
    (concert) =>
      (range.from === null || concert.date >= range.from) &&
      (range.to === null || concert.date <= range.to) &&
      (cityId === undefined || concert.cityId === cityId),
  );
}
