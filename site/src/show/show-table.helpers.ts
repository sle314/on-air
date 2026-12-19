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
import type { SearchParams } from "@/shared/urls";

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
  }: {
    raw: SearchParams;
    all: Row[];
    spec: TableSpec<Row, Sort>;
    sortLabels: Record<Sort, string>;
    base: string;
    toRow: (row: Row, range: DateRange) => ListRow;
  },
  tc: CountryText & Translate<"nothing">,
  t: Translate<"emptyDates" | "emptyLetter">,
) {
  const state = parseTable(raw, spec);
  const page = tablePage(all, state, spec);
  const href = (change: Partial<TableState<Sort>>) => tableHref(base, state, change, spec);
  const dated = state.from !== null || state.to !== null;
  const kept = {
    ...(state.sort === spec.sorts[0] ? {} : { sort: state.sort }),
    ...(state.size === PAGE_SIZES[0] ? {} : { size: String(state.size) }),
  };
  return {
    // Within a range the controls stay, so the range can be changed or cleared.
    empty: page.empty && !dated,
    range: spec.dated
      ? {
          from: state.from,
          to: state.to,
          keep: [
            ...Object.entries(kept).map(([name, value]) => ({ name, value })),
            ...state.countries.map((code) => ({ name: "country", value: code })),
            ...(state.except && state.countries.length > 0 ? [{ name: "except", value: "1" }] : []),
            ...(state.letter ? [{ name: "letter", value: state.letter }] : []),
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
              ...kept,
              ...(state.from ? { from: state.from } : {}),
              ...(state.to ? { to: state.to } : {}),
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
    emptyNote:
      page.total > 0
        ? null
        : page.empty
          ? t("emptyDates")
          : page.matched === 0
            ? tc("nothing")
            : t("emptyLetter"),
    rows: page.rows.map((row) => toRow(row, state)),
    // Opened rows hold children counted over the range they opened in.
    rangeKey: `${state.from ?? ""}~${state.to ?? ""}`,
    start: page.start,
    numbered: isRanking(state, spec),
  };
}
