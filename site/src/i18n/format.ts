import { locale } from ".";

const twoDigits = (n: number) => String(n).padStart(2, "0");

/** A position in the audio, e.g. "9:00" or "1:02:30". */
export function clock(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(total % 60)}`
    : `${minutes}:${twoDigits(total % 60)}`;
}

/** Play times are a clip step apart, so they are shown as approximate clock positions. */
export const approximateTime = (seconds: number) => `≈\u00a0${clock(seconds)}`;

const hourUnit = new Intl.NumberFormat(locale, {
  style: "unit",
  unit: "hour",
  unitDisplay: "short",
});
const minuteUnit = new Intl.NumberFormat(locale, {
  style: "unit",
  unit: "minute",
  unitDisplay: "short",
});

export function duration(seconds: number): string {
  const minutes = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds / 60)) : 0;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return minuteUnit.format(rest);
  return rest ? `${hourUnit.format(hours)} ${minuteUnit.format(rest)}` : hourUnit.format(hours);
}

const calendarDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });

/** An air date is a calendar day ("2026-12-11"), shown the same in every time zone. */
export function airDate(day: string): string {
  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? day : calendarDate.format(date);
}

const monthAndYear = new Intl.DateTimeFormat(locale, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthAlone = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });

/** A calendar month ("2026-01"), as "Jan 2026", or "Jan" when `short`. */
export function monthName(month: string, short = false): string {
  const date = new Date(`${month.slice(0, 7)}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return month;
  return (short ? monthAlone : monthAndYear).format(date);
}

const monthLong = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });

/** A month of any year, 1 to 12, as "December". */
export const monthOfYear = (month: number): string =>
  monthLong.format(new Date(Date.UTC(2000, month - 1, 1)));

const numbers = new Intl.NumberFormat(locale);

export function number(n: number): string {
  return numbers.format(n);
}

/** States that no longer exist, named by the messages: Intl calls "YU" Serbia and has no "XC". */
export const FORMER_STATES = ["YU", "XC"] as const;
export type FormerState = (typeof FORMER_STATES)[number];

export const isFormerState = (code: string): code is FormerState =>
  FORMER_STATES.some((former) => former === code);

const regions = new Intl.DisplayNames(locale, { type: "region", fallback: "code" });

/** A country's name from its ISO code, e.g. "RS" → "Serbia". */
export function countryName(code: string, formerName: (code: FormerState) => string): string {
  if (isFormerState(code)) return formerName(code);
  try {
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}

const eitherOf = new Intl.ListFormat(locale, { type: "disjunction" });
const allOf = new Intl.ListFormat(locale, { type: "conjunction" });

/** "Serbia or Yugoslavia". */
export const anyOfList = (items: string[]) => eitherOf.format(items);
/** "United Kingdom and United States". */
export const allOfList = (items: string[]) => allOf.format(items);
