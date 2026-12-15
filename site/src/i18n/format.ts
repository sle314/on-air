import { locale } from ".";

const twoDigits = (n: number) => String(n).padStart(2, "0");

/** Play times are a clip step apart, so they are shown as approximate clock positions. */
export function approximateTime(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const clock = hours
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(total % 60)}`
    : `${minutes}:${twoDigits(total % 60)}`;
  return `≈\u00a0${clock}`;
}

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

const numbers = new Intl.NumberFormat(locale);

export function number(n: number): string {
  return numbers.format(n);
}
