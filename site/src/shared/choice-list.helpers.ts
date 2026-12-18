import { locale } from "@/i18n/index";

/** Above this many choices, a box to narrow them by name. */
const SEARCH_FROM = 20;

export interface Choice {
  value: string;
  label: string;
}

export const offersSearch = (search: string | undefined, choices: number) =>
  search !== undefined && choices > SEARCH_FROM;

export function choiceRows(options: Choice[], picked: readonly string[], text: string) {
  const ticked = new Set(picked);
  const wanted = text.trim().toLocaleLowerCase(locale);
  return options.map((option) => ({
    ...option,
    ticked: ticked.has(option.value),
    // Keyed by its tick, so one left over from before a link changed the filter goes.
    checkboxKey: String(ticked.has(option.value)),
    hidden: wanted !== "" && !option.label.toLocaleLowerCase(locale).includes(wanted),
  }));
}
