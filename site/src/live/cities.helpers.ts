import { type FormerText, localCountryName } from "@/countries/names";
import { locale, type Translate } from "@/i18n/index";
import { placeOf } from "@/live/live-page.helpers";
import type { BandCity } from "@/live/queries";
import { plainId } from "@/shared/urls";
import type { Carried } from "@/show/show-table.helpers";

/** The address parameter naming a town. */
export const CITY_PARAM = "city";

export type CityText = Translate<"cities.label" | "cities.all" | "cities.option">;

const collator = new Intl.Collator(locale);

/** The picker's choices, each town with its concerts; none for a band seen in one town. */
export function cityPickerView(cities: BandCity[], t: CityText, tc: FormerText) {
  if (cities.length < 2) return null;
  return {
    param: CITY_PARAM,
    label: t("cities.label"),
    allText: t("cities.all"),
    options: byCountryAndName(cities, tc).map((city) => ({
      value: String(city.id),
      text: t("cities.option", { place: placeOfCity(city, tc), count: city.concerts }),
    })),
  };
}

// The state tells apart towns of one name in a country.
const placeOfCity = (city: BandCity, tc: FormerText) =>
  placeOf({ venue: null, city: city.name, state: city.state, country: city.country }, tc) ??
  city.name;

/** Towns by their country's local name, those with no country last, then by name and state. */
function byCountryAndName(cities: BandCity[], tc: FormerText): BandCity[] {
  const named = cities.map((city) => ({
    city,
    country: city.country ? localCountryName(city.country, tc) : null,
  }));
  return named
    .sort(
      (a, b) =>
        Number(a.country === null) - Number(b.country === null) ||
        collator.compare(a.country ?? "", b.country ?? "") ||
        collator.compare(a.city.name, b.city.name) ||
        collator.compare(a.city.state ?? "", b.city.state ?? "") ||
        a.city.id - b.city.id,
    )
    .map(({ city }) => city);
}

/** The town the address picks, when it is one of the band's. */
export function pickedCity(carried: Carried, cities: BandCity[]): number | undefined {
  const value = carried[CITY_PARAM];
  const id = value === undefined ? null : plainId(value);
  return cities.some((city) => city.id === id) ? (id ?? undefined) : undefined;
}
