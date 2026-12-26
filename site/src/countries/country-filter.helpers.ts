import type { CountryFilter } from "@/countries/filter";
import { type Country, type CountryText, countrySummary, namedCountries } from "@/countries/names";
import { withQuery } from "@/shared/urls";

export const countryFieldsView = (offered: Country[], filter: CountryFilter) => ({
  options: offered.map((country) => ({ value: country.code, label: country.name })),
  // Keyed by the pick, so a radio left over from before a link changed the filter goes.
  only: { picked: !filter.except, key: String(!filter.except) },
  except: { picked: filter.except, key: String(filter.except) },
});

export const countryFilterFormView = (
  action: string,
  keep: Record<string, string>,
  filter: CountryFilter,
  t: CountryText,
) => ({
  kept: Object.entries(keep).map(([name, value]) => ({ name, value })),
  clear:
    filter.countries.length > 0
      ? { href: withQuery(action, new URLSearchParams(keep)), label: t("clear") }
      : undefined,
});

export const countryPickerView = (filter: CountryFilter, t: CountryText) => ({
  summary: countrySummary(filter, t),
});

/** The countries a filter offers: those of the rows and those already picked; null when there
 * is none to pick or clear. */
export function countryChoices(offered: string[], filter: CountryFilter, tc: CountryText) {
  return offered.length > 0 || filter.countries.length > 0
    ? { offered: namedCountries([...offered, ...filter.countries], tc), filter }
    : null;
}
