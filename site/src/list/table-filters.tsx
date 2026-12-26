import { CountryPicker } from "@/countries/country-filter";
import type { CountryFilter } from "@/countries/filter";
import type { Country, CountryText } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import { FilterBar } from "@/shared/filter-bar";
import { FilterField } from "@/shared/filter-field";
import { DateInput } from "@/stats/stats-filters";

interface Clear {
  href: string;
  label: string;
}

/** A table's dates and countries, applied as they change, as the stats filters are; the
 * table's sort and the page's own filters ride along in hidden fields. */
export function TableFilters({
  action,
  keep,
  range,
  countries,
  t,
  tc,
}: {
  action: string;
  keep: { name: string; value: string }[];
  range: { from: string | null; to: string | null; fromClear?: Clear; toClear?: Clear } | null;
  countries: { offered: Country[]; filter: CountryFilter; clear?: Clear } | null;
  t: Translate<"from" | "to" | "countries">;
  tc: CountryText;
}) {
  return (
    <FilterBar
      action={action}
      inline
      filters={
        <>
          {keep.map((field) => (
            <input
              key={`${field.name}=${field.value}`}
              type="hidden"
              name={field.name}
              value={field.value}
            />
          ))}
          {range && (
            <>
              <FilterField id="table-from" label={t("from")} clear={range.fromClear}>
                <DateInput id="table-from" name="from" value={range.from} />
              </FilterField>
              <FilterField id="table-to" label={t("to")} clear={range.toClear}>
                <DateInput id="table-to" name="to" value={range.to} />
              </FilterField>
            </>
          )}
          {countries && (
            <FilterField label={t("countries")} clear={countries.clear}>
              <CountryPicker filter={countries.filter} offered={countries.offered} t={tc} />
            </FilterField>
          )}
        </>
      }
    />
  );
}
