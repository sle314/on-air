import type { CountryFilter } from "@/countries/filter";
import { allOfList, anyOfList, countryName, type FormerState } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { locale } from "@/i18n/index";

export type FormerText = Translate<`former.${FormerState}`>;

export type CountryText = Translate<
  | `former.${FormerState}`
  | "any"
  | "only"
  | "except"
  | "pick"
  | "mode"
  | "onlyChoice"
  | "exceptChoice"
  | "apply"
  | "clear"
>;

export interface Country {
  code: string;
  name: string;
}

const collator = new Intl.Collator(locale);

/** A country's name, a former state's from the `countries` messages. */
export const localCountryName = (code: string, t: FormerText) =>
  countryName(code, (former) => t(`former.${former}`));

/** Country codes with their names, sorted by name. */
export function namedCountries(codes: Iterable<string>, t: CountryText): Country[] {
  return [...new Set(codes)]
    .map((code) => ({ code, name: localCountryName(code, t) }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

/** What the filter keeps, e.g. "Only from Serbia or Yugoslavia". */
export function countrySummary(filter: CountryFilter, t: CountryText): string {
  if (filter.countries.length === 0) return t("any");
  const names = namedCountries(filter.countries, t).map((country) => country.name);
  return filter.except
    ? t("except", { countries: allOfList(names) })
    : t("only", { countries: anyOfList(names) });
}
