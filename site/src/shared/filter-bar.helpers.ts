import { yearOf } from "@/shared/dates";

/** How long typing in a search field pauses before its results load. */
export const SEARCH_PAUSE_MS = 350;

/** Whether a filter query holds a search. */
export const searching = (query: string) => new URLSearchParams(query).has("q");

/** A year typed digit by digit passes through 0002 and the like; earlier ones are unfinished. */
const FIRST_YEAR = 1900;

interface Field {
  type: string;
  value: string;
}

/** Whether a field is one typed out character by character: a date or a year. */
export const typed = (field: Field) => field.type === "date" || field.type === "number";

/** Whether a typed field holds a value worth applying: empty, or a date or year typed out to
 * its full year, not one still being typed. */
export function whole(field: Field): boolean {
  if (field.value === "") return true;
  if (field.type === "date") return yearOf(field.value) >= FIRST_YEAR;
  if (field.type === "number") return field.value.length === 4;
  return true;
}

/** The query a form's fields make, without empty, dropped or half-typed ones. */
export function filterQuery(
  entries: Iterable<[string, FormDataEntryValue]>,
  drop: readonly string[],
  half: (name: string) => boolean,
): string {
  const search = new URLSearchParams();
  for (const [name, value] of entries) {
    if (typeof value === "string" && value !== "" && !drop.includes(name) && !half(name)) {
      search.append(name, value);
    }
  }
  return search.toString();
}
