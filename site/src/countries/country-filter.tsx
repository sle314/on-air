import Form from "next/form";
import Link from "next/link";
import { allOfList, anyOfList, countryName } from "@/i18n/format";
import { locale } from "@/i18n/index";
import type { Translate } from "@/list/rows";
import type { CountryFilter } from "@/list/table";
import { Button, buttonVariants } from "@/shared/ui/button";

/** The country messages the filter needs, from the `countries` namespace. */
export type CountryText = Translate<
  | "former.YU"
  | "former.XC"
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

/** Country codes with their names, sorted by name. */
export function namedCountries(codes: Iterable<string>, t: CountryText): Country[] {
  return [...new Set(codes)]
    .map((code) => ({ code, name: countryName(code, (former) => t(`former.${former}`)) }))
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

/** Checkboxes for the offered countries and the choice of keeping or leaving out the checked
 * ones, for a GET form: they submit as `country` repeated and `except=1`. */
export function CountryFields({
  offered,
  filter,
  t,
}: {
  offered: Country[];
  filter: CountryFilter;
  t: CountryText;
}) {
  const picked = new Set(filter.countries);
  return (
    <div className="space-y-3 text-sm">
      <fieldset>
        <legend className="mb-2 text-muted-foreground">{t("pick")}</legend>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 gap-y-1">
          {offered.map((country) => (
            <li key={country.code}>
              <label className="flex items-center gap-2 whitespace-nowrap" title={country.name}>
                {/* Keyed by its tick, so one left over from before a link changed the filter goes. */}
                <input
                  key={String(picked.has(country.code))}
                  type="checkbox"
                  name="country"
                  value={country.code}
                  defaultChecked={picked.has(country.code)}
                  className="accent-primary"
                />
                <span className="truncate">{country.name}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <legend className="sr-only">{t("mode")}</legend>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            key={String(!filter.except)}
            name="except"
            value=""
            defaultChecked={!filter.except}
            className="accent-primary"
          />
          {t("onlyChoice")}
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            key={String(filter.except)}
            name="except"
            value="1"
            defaultChecked={filter.except}
            className="accent-primary"
          />
          {t("exceptChoice")}
        </label>
      </fieldset>
    </div>
  );
}

/** A link that drops the country filter, shown only while one is set. */
export function ClearCountries({
  href,
  filter,
  t,
}: {
  href: string;
  filter: CountryFilter;
  t: CountryText;
}) {
  if (filter.countries.length === 0) return null;
  return (
    <Link
      href={href}
      className={buttonVariants({ variant: "ghost", size: "sm", className: "mt-1 shrink-0" })}
    >
      {t("clear")}
    </Link>
  );
}

/** A collapsible form that filters a table by country, keeping the given fields. */
export function CountryFilterForm({
  action,
  keep,
  offered,
  filter,
  t,
}: {
  action: string;
  /** Other state the table keeps when the filter changes, e.g. its sort. */
  keep: Record<string, string>;
  offered: Country[];
  filter: CountryFilter;
  t: CountryText;
}) {
  return (
    <div className="flex items-start gap-2">
      <details className="min-w-0 flex-1 rounded-lg border px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">
          {countrySummary(filter, t)}
        </summary>
        <Form action={action} className="mt-3 space-y-3 pb-1">
          {Object.entries(keep).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <CountryFields offered={offered} filter={filter} t={t} />
          <Button type="submit" size="sm">
            {t("apply")}
          </Button>
        </Form>
      </details>
      <ClearCountries href={withQuery(action, keep)} filter={filter} t={t} />
    </div>
  );
}

function withQuery(action: string, keep: Record<string, string>): string {
  const query = new URLSearchParams(keep).toString();
  return query ? `${action}?${query}` : action;
}
