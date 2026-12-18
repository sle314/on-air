import { type CountryText, namedCountries } from "@/countries/names";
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
import type { SearchParams } from "@/shared/urls";

export function showTableView<Row, Sort extends string>(
  {
    raw,
    all,
    spec,
    sortLabels,
    base,
    toRow,
  }: {
    raw: SearchParams;
    all: Row[];
    spec: TableSpec<Row, Sort>;
    sortLabels: Record<Sort, string>;
    base: string;
    toRow: (row: Row) => ListRow;
  },
  tc: CountryText,
) {
  const state = parseTable(raw, spec);
  const page = tablePage(all, state, spec);
  const href = (change: Partial<TableState<Sort>>) => tableHref(base, state, change, spec);
  return {
    empty: page.empty,
    sorts: {
      current: state.sort,
      choices: spec.sorts.map((sort) => ({
        value: sort,
        text: sortLabels[sort],
        href: href({ sort }),
      })),
    },
    sizes:
      all.length > PAGE_SIZES[0]
        ? {
            current: String(state.size),
            choices: PAGE_SIZES.map((size) => ({
              value: String(size),
              text: String(size),
              href: href({ size }),
            })),
          }
        : null,
    countries:
      page.countries.length > 0 || state.countries.length > 0
        ? {
            keep: {
              ...(state.sort === spec.sorts[0] ? {} : { sort: state.sort }),
              ...(state.size === PAGE_SIZES[0] ? {} : { size: String(state.size) }),
            },
            offered: namedCountries([...page.countries, ...state.countries], tc),
            filter: state,
          }
        : null,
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
    nothingShown: page.total === 0,
    nothingFromCountries: page.matched === 0,
    rows: page.rows.map(toRow),
    start: page.start,
    numbered: isRanking(state, spec),
  };
}
