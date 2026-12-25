import { type CountryText, namedCountries } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import type { ListRow } from "@/list/rows";
import {
  isRanking,
  type Letter,
  PAGE_SIZES,
  parseTable,
  type TableSpec,
  type TableState,
  tableHref,
  tablePage,
} from "@/list/table";
import type { DateRange } from "@/shared/date-range";
import { firstParam, plainId, type SearchParams } from "@/shared/urls";

/** The rows a request's own filter kept, and why it kept them all when it couldn't apply. */
export interface Kept<Row> {
  rows: Row[];
  note: string | null;
}

/** Filters a page keeps beside the table's own state, named in its address, e.g. a tour. */
export type Carried = Record<string, string>;

/** The id the address gives a carried parameter, when it is one of these. */
export function pickedId(
  carried: Carried,
  param: string,
  among: readonly { id: number }[],
): number | undefined {
  const value = carried[param];
  const id = value === undefined ? null : plainId(value);
  return among.some((one) => one.id === id) ? (id ?? undefined) : undefined;
}

/** Filters in memory what the cached rows weren't asked to filter: the table's range, or values
 * it carries. */
export type Narrow<Row> = (rows: Row[], range: DateRange, carried: Carried) => Row[];

/** The values the address gives the parameters a table carries along. */
export function carriedOf(raw: SearchParams, names: readonly string[]): Carried {
  return Object.fromEntries(
    names.flatMap((name) => {
      const value = firstParam(raw, name);
      return value ? [[name, value]] : [];
    }),
  );
}

const withCarried = (href: string, carried: Carried) => {
  const entries = Object.entries(carried);
  if (entries.length === 0) return href;
  return `${href}${href.includes("?") ? "&" : "?"}${new URLSearchParams(entries)}`;
};

/** The air dates a table's rows are counted over, as its address asks; all of them when the
 * table isn't dated. */
export const tableRange = <Row, Sort extends string>(
  raw: SearchParams,
  spec: TableSpec<Row, Sort>,
): DateRange => {
  const { from, to } = parseTable(raw, spec);
  return { from, to };
};

export function showTableView<Row, Sort extends string>(
  {
    raw,
    all,
    spec,
    sortLabels,
    base,
    toRow,
    carried = {},
    narrow,
    ownFilters = false,
    loaded,
  }: {
    raw: SearchParams;
    all: Row[];
    spec: TableSpec<Row, Sort>;
    sortLabels: Record<Sort, string>;
    base: string;
    toRow: (row: Row, range: DateRange, carried: Carried) => ListRow;
    carried?: Carried;
    narrow?: Narrow<Row>;
    /** Whether the page puts filters of its own in the panel. */
    ownFilters?: boolean;
    /** How many rows loaded before a filter of the request's own kept `all`, when one did. */
    loaded?: number;
  },
  tc: CountryText & Translate<"nothing">,
  t: Translate<"emptyDates" | "emptyLetter" | "noMatch">,
) {
  const state = parseTable(raw, spec);
  const leftOut = narrow !== undefined || loaded !== undefined;
  const kept = narrow ? narrow(all, state, carried) : all;
  const page = tablePage(kept, state, spec);
  const href = (change: Partial<TableState<Sort>>) =>
    withCarried(tableHref(base, state, change, spec), carried);
  const carriedFields = Object.entries(carried).map(([name, value]) => ({ name, value }));
  const dated = state.from !== null || state.to !== null;
  const shown = {
    ...(state.sort === spec.sorts[0] ? {} : { sort: state.sort }),
    ...(state.size === PAGE_SIZES[0] ? {} : { size: String(state.size) }),
  };
  const countries =
    page.countries.length > 0 || state.countries.length > 0
      ? {
          keep: {
            ...shown,
            ...(state.from ? { from: state.from } : {}),
            ...(state.to ? { to: state.to } : {}),
            ...carried,
          },
          offered: namedCountries([...page.countries, ...state.countries], tc),
          filter: state,
        }
      : null;
  return {
    filtered: ownFilters || spec.dated === true || countries !== null,
    // Within a range, or with rows its filters left out, the controls stay to change them.
    empty: leftOut ? (loaded ?? all.length) === 0 : page.empty && !dated,
    range: spec.dated
      ? {
          from: state.from,
          to: state.to,
          keep: [
            ...Object.entries(shown).map(([name, value]) => ({ name, value })),
            ...state.countries.map((code) => ({ name: "country", value: code })),
            ...(state.except && state.countries.length > 0 ? [{ name: "except", value: "1" }] : []),
            ...(state.letter ? [{ name: "letter", value: state.letter }] : []),
            ...carriedFields,
          ],
          clearHref: dated ? href({ from: null, to: null }) : null,
        }
      : null,
    sorts: {
      current: state.sort,
      choices: spec.sorts.map((sort) => ({
        value: sort,
        text: sortLabels[sort],
        href: href({ sort }),
      })),
    },
    sizes:
      kept.length > PAGE_SIZES[0]
        ? {
            current: String(state.size),
            choices: PAGE_SIZES.map((size) => ({
              value: String(size),
              text: String(size),
              href: href({ size }),
            })),
          }
        : null,
    countries,
    letters: {
      current: state.letter,
      available: page.letters,
      hrefFor: (letter: Letter | null) => href({ letter }),
    },
    pages: {
      page: page.page,
      pages: page.pages,
      hrefFor: (number: number) => href({ page: number }),
    },
    emptyNote:
      page.total > 0
        ? null
        : leftOut && page.empty
          ? t("noMatch")
          : page.empty
            ? t("emptyDates")
            : page.matched === 0
              ? tc("nothing")
              : t("emptyLetter"),
    rows: page.rows.map((row) => toRow(row, state, carried)),
    // Opened rows hold children counted over the range and filters they opened in.
    rangeKey: withCarried(`${state.from ?? ""}~${state.to ?? ""}`, carried),
    start: page.start,
    numbered: isRanking(state, spec),
  };
}
