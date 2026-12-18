import { parseCountries } from "@/countries/filter";
import { type CountryText, namedCountries } from "@/countries/names";
import type { ListRow } from "@/list/rows";
import { parseTable, type TableSpec, tablePage } from "@/list/table";
import { type SearchParams, withQuery } from "@/shared/urls";

export const OVERVIEW_SIZE = 10;

/** The page's address with one list moved to another page; the other lists keep theirs. */
export function overviewHref(base: string, raw: SearchParams, param: string, page: number): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    if (name === param) continue;
    for (const each of [value].flat()) if (each !== undefined) query.append(name, each);
  }
  if (page > 1) query.set(param, String(page));
  return withQuery(base, query);
}

export function overviewListView<Row, Sort extends string>({
  raw,
  param,
  base,
  rows,
  spec,
  toRow,
}: {
  raw: SearchParams;
  param: string;
  base: string;
  rows: Row[];
  spec: TableSpec<Row, Sort>;
  toRow: (row: Row) => ListRow;
}) {
  const state = parseTable({ page: raw[param], country: raw.country, except: raw.except }, spec);
  const page = tablePage(rows, state, spec, OVERVIEW_SIZE);
  return {
    nothingFromCountries: page.total === 0 && state.countries.length > 0,
    rows: page.rows.map(toRow),
    start: page.start,
    page: page.page,
    pages: page.pages,
    hrefFor: (number: number) => overviewHref(base, raw, param, number),
  };
}

/** Null when there is no country to pick or clear. */
export function overviewCountryFilterView(raw: SearchParams, offered: string[], tc: CountryText) {
  const filter = parseCountries(raw);
  if (offered.length === 0 && filter.countries.length === 0) return null;
  return { offered: namedCountries([...offered, ...filter.countries], tc), filter };
}
