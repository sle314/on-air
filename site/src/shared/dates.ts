/** The year of an ISO date or month, e.g. 2026 for "2026-03-01". */
export const yearOf = (date: string) => Number(date.slice(0, 4));

/** Days from one YYYY-MM-DD date to another. */
export const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / 86_400_000;
