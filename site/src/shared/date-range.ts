import type { SearchParams } from "@/shared/urls";

/** First and last air day asked for, as "2026-01-31", either end open. */
export interface DateRange {
  from: string | null;
  to: string | null;
}

export const ANY_DATE: DateRange = { from: null, to: null };

/** Whether a day, as "2026-01-31", falls within the range, either end open. */
export const withinRange = (day: string, range: DateRange) =>
  (range.from === null || day >= range.from) && (range.to === null || day <= range.to);

function day(value: string | undefined): string | null {
  // Year 0000 is a valid JS date but Postgres refuses it.
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

const first = (raw: SearchParams, name: string) => [raw[name]].flat()[0];

/** The range an address asks for; a reversed one is turned round, a malformed end left open. */
export function parseDateRange(raw: SearchParams): DateRange {
  const from = day(first(raw, "from"));
  const to = day(first(raw, "to"));
  return from && to && from > to ? { from: to, to: from } : { from, to };
}
