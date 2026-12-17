import type { SearchParams } from "@/shared/urls";

/** Rows kept by country: those from any of `countries`, or with `except` those from none. */
export interface CountryFilter {
  countries: string[];
  except: boolean;
}

export const ANY_COUNTRY: CountryFilter = { countries: [], except: false };

/** Two capital letters: an ISO 3166-1 code, or a former state's such as "YU". */
const COUNTRY_CODE = /^[A-Z]{2}$/;

/** The country filter an address asks for: `country` repeated, and `except=1` to invert it. */
export function parseCountries(raw: SearchParams): CountryFilter {
  const picked = [raw.country]
    .flat()
    .filter((code): code is string => code !== undefined && COUNTRY_CODE.test(code));
  const countries = [...new Set(picked)].sort();
  return { countries, except: countries.length > 0 && [raw.except].flat()[0] === "1" };
}
