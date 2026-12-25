import { ANY_COUNTRY, type CountryFilter, parseCountries } from "@/countries/filter";
import { ANY_DATE, type DateRange, parseDateRange } from "@/shared/date-range";
import { type SearchParams, withQuery } from "@/shared/urls";

/** Rows a page can show; the first is the default. */
export const PAGE_SIZES = [20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** Letters a row can be filed under; `#` holds everything that doesn't start with a–z. */
export const LETTERS = [..."abcdefghijklmnopqrstuvwxyz", "#"] as const;
export type Letter = (typeof LETTERS)[number];

type Compare<Row> = (a: Row, b: Row) => number;

export interface TableSpec<Row, Sort extends string> {
  /** The first is the default. */
  sorts: readonly [Sort, ...Sort[]];
  order: Record<Sort, Compare<Row>>;
  /** The folded key whose first character files a row under a letter; none for no letters. */
  letterKey?: (row: Row) => string;
  /** Whether the default order is a ranking worth numbering. */
  ranks: boolean;
  /** The country codes a row comes from; none for no country filter. */
  countriesOf?: (row: Row) => readonly string[];
  /** Whether the rows can be counted over a range of air dates. */
  dated?: boolean;
}

export interface TableState<Sort extends string> extends CountryFilter, DateRange {
  sort: Sort;
  letter: Letter | null;
  page: number;
  size: PageSize;
}

export interface TablePage<Row> {
  rows: Row[];
  total: number;
  page: number;
  pages: number;
  /** Letters that have rows, before filtering by letter, so every one stays reachable. */
  letters: Letter[];
  /** Codes of the countries any row comes from, before filtering, in no particular order. */
  countries: string[];
  /** Rows the country filter keeps, whatever the letter. */
  matched: number;
  /** The rank of the first row shown. */
  start: number;
  /** The table has no rows at all, whatever the letter. */
  empty: boolean;
}

export function letterOf(key: string): Letter {
  const first = key.charAt(0);
  return first >= "a" && first <= "z" ? (first as Letter) : "#";
}

export function parseTable<Row, Sort extends string>(
  raw: SearchParams,
  spec: TableSpec<Row, Sort>,
): TableState<Sort> {
  const value = (name: string) => [raw[name]].flat()[0];
  const sort = value("sort");
  const letter = spec.letterKey ? LETTERS.find((known) => known === value("letter")) : undefined;
  const page = value("page");
  const size = PAGE_SIZES.find((known) => String(known) === value("size"));
  return {
    sort: spec.sorts.find((known) => known === sort) ?? defaultSort(spec),
    letter: letter ?? null,
    page: page && /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
    size: size ?? PAGE_SIZES[0],
    ...(spec.countriesOf ? parseCountries(raw) : ANY_COUNTRY),
    ...(spec.dated ? parseDateRange(raw) : ANY_DATE),
  };
}

export function tablePage<Row, Sort extends string>(
  rows: Row[],
  state: TableState<Sort>,
  spec: TableSpec<Row, Sort>,
  size: number = state.size,
): TablePage<Row> {
  const { letterKey } = spec;
  const matching = keptByCountry(rows, state, spec);
  const filed = new Set(letterKey ? matching.map((row) => letterOf(letterKey(row))) : []);
  const kept =
    letterKey && state.letter
      ? matching.filter((row) => letterOf(letterKey(row)) === state.letter)
      : matching;
  const pages = Math.max(1, Math.ceil(kept.length / size));
  const page = Math.min(state.page, pages);
  const first = (page - 1) * size;
  return {
    rows: kept.toSorted(spec.order[state.sort]).slice(first, first + size),
    total: kept.length,
    page,
    pages,
    letters: LETTERS.filter((letter) => filed.has(letter)),
    countries: countriesIn(rows, spec),
    matched: matching.length,
    start: first + 1,
    empty: rows.length === 0,
  };
}

/** The rows a country filter keeps: all of them when it names no country. */
export function keptByCountry<Row, Sort extends string>(
  rows: Row[],
  filter: CountryFilter,
  { countriesOf }: TableSpec<Row, Sort>,
): Row[] {
  if (!countriesOf || filter.countries.length === 0) return rows;
  return rows.filter(
    (row) => countriesOf(row).some((code) => filter.countries.includes(code)) !== filter.except,
  );
}

/** Codes of the countries any of the rows comes from, in no particular order. */
export const countriesIn = <Row, Sort extends string>(rows: Row[], spec: TableSpec<Row, Sort>) =>
  spec.countriesOf ? [...new Set(rows.flatMap(spec.countriesOf))] : [];

/** Whether a row's place is a rank worth numbering: a ranking's default order, every letter. */
export const isRanking = <Row, Sort extends string>(
  state: TableState<Sort>,
  spec: TableSpec<Row, Sort>,
) => spec.ranks && state.letter === null && state.sort === defaultSort(spec);

/** A link to the table with some of its state changed; a new sort, letter, size or country filter
 * starts at page 1, and defaults are left out so each view has one address. */
export function tableHref<Row, Sort extends string>(
  base: string,
  state: TableState<Sort>,
  change: Partial<TableState<Sort>>,
  spec: TableSpec<Row, Sort>,
): string {
  const next = { ...state, ...("page" in change ? {} : { page: 1 }), ...change };
  return withQuery(base, tableParams(next, spec));
}

/** The table's state as its address's parameters, defaults left out. */
export function tableParams<Row, Sort extends string>(
  state: TableState<Sort>,
  spec: TableSpec<Row, Sort>,
): URLSearchParams {
  const query = new URLSearchParams();
  if (state.sort !== defaultSort(spec)) query.set("sort", state.sort);
  if (state.from) query.set("from", state.from);
  if (state.to) query.set("to", state.to);
  if (state.letter) query.set("letter", state.letter);
  for (const code of state.countries) query.append("country", code);
  if (state.except && state.countries.length > 0) query.set("except", "1");
  if (state.page > 1) query.set("page", String(state.page));
  if (state.size !== PAGE_SIZES[0]) query.set("size", String(state.size));
  return query;
}

/** Page numbers to offer: the first, the last and the current one's neighbours, with a gap
 * wherever numbers are skipped. */
export function pageNumbers(page: number, pages: number): (number | "gap")[] {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((number) => number >= 1 && number <= pages)
    .sort((a, b) => a - b);
  return shown.flatMap((number, index) =>
    index > 0 && number - (shown[index - 1] ?? 0) > 1 ? ["gap" as const, number] : [number],
  );
}

const defaultSort = <Row, Sort extends string>(spec: TableSpec<Row, Sort>) => spec.sorts[0];

export const byOrder =
  <Row>(...compares: Compare<Row>[]): Compare<Row> =>
  (a, b) => {
    for (const compare of compares) {
      const order = compare(a, b);
      if (order !== 0) return order;
    }
    return 0;
  };

export const most =
  <Row>(value: (row: Row) => number): Compare<Row> =>
  (a, b) =>
    value(b) - value(a);

export const latest =
  <Row>(day: (row: Row) => string): Compare<Row> =>
  (a, b) =>
    codeUnits(day(b), day(a));

export const earliest =
  <Row>(day: (row: Row) => string): Compare<Row> =>
  (a, b) =>
    codeUnits(day(a), day(b));

export const lowest =
  <Row>(id: (row: Row) => number): Compare<Row> =>
  (a, b) =>
    id(a) - id(b);

/** A–Z by folded key, letters first and the `#` bucket after "z", matching the letter bar. */
export const alphabetical =
  <Row>(key: (row: Row) => string): Compare<Row> =>
  (a, b) =>
    Number(letterOf(key(a)) === "#") - Number(letterOf(key(b)) === "#") ||
    codeUnits(key(a), key(b));

const codeUnits = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
