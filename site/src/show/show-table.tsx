import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { CountryFilterForm } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import { DateRangeForm } from "@/list/date-range-form";
import type { ListRow } from "@/list/rows";
import type { TableSpec } from "@/list/table";
import { Choices, LetterBar, Pagination } from "@/list/table-controls";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import type { DateRange } from "@/shared/date-range";
import { FilterPanel } from "@/shared/filter-panel";
import { ListNote } from "@/shared/list-page";
import type { SearchParams } from "@/shared/urls";
import {
  type Carried,
  carriedOf,
  type Kept,
  type Narrow,
  showTableView,
  tableRange,
} from "@/show/show-table.helpers";
import { TableChoicesRow, TableStack } from "@/show/show-table.style";
import { TableBody } from "@/show/table-body";

interface Props<Row, Sort extends string> {
  /** Awaited here, so only the table waits for the request and the page around it is built ahead. */
  searchParams: Promise<SearchParams>;
  /** The rows aired within a range, or every row when `narrow` keeps to it; a table that isn't
   * dated is always asked for every date. Also given the values of the parameters it carries. */
  rows: (range: DateRange, carried: Carried) => Promise<Row[]>;
  /** Parameters of the page's own the table keeps in its links and forms. */
  carry?: readonly string[];
  spec: TableSpec<Row, Sort>;
  sortLabels: Record<Sort, string>;
  /** Says what the letters file rows by; a table without letters has none. */
  letterLabel?: string;
  base: string;
  toRow: (row: Row, range: DateRange, carried: Carried) => ListRow;
  emptyText: string;
  narrow?: Narrow<Row>;
  /** The page's own filters, first in the panel with the table's dates and countries. */
  filters?: ReactNode;
  /** Keeps the rows to a filter of the request's own, such as the visitor's marks, after the
   * table knows it has rows at all, so keeping none reads as no match, not an empty table. */
  keep?: (rows: Row[], carried: Carried) => Promise<Kept<Row>>;
}

/** A sortable table of a show's rows, filtered by letter and paged, its state in the address. */
export async function ShowTable<Row, Sort extends string>({
  searchParams,
  rows,
  spec,
  sortLabels,
  letterLabel,
  base,
  toRow,
  emptyText,
  carry = [],
  narrow,
  filters,
  keep,
}: Props<Row, Sort>) {
  const [raw, t, tc] = await Promise.all([
    searchParams,
    getTranslations("table"),
    getTranslations("countries"),
  ]);
  const carried = carriedOf(raw, carry);
  const loaded = await rows(tableRange(raw, spec), carried);
  const kept = keep ? await keep(loaded, carried) : { rows: loaded, note: null };
  const all = kept.rows;
  const view = showTableView(
    {
      raw,
      all,
      loaded: keep ? loaded.length : undefined,
      spec,
      sortLabels,
      base,
      toRow,
      carried,
      narrow,
      ownFilters: Boolean(filters),
    },
    tc,
    t,
  );
  if (view.empty) {
    return (
      <TableStack>
        {filters && <FilterPanel>{filters}</FilterPanel>}
        <TableBody>
          <ListNote>{emptyText}</ListNote>
        </TableBody>
      </TableStack>
    );
  }
  return (
    <TableStack>
      {view.filtered && (
        <FilterPanel>
          {filters}
          {view.range && (
            <DateRangeForm
              action={base}
              keep={view.range.keep}
              from={view.range.from}
              to={view.range.to}
              clearHref={view.range.clearHref}
              t={t}
            />
          )}
          {view.countries && (
            <CountryFilterForm
              action={base}
              keep={view.countries.keep}
              offered={view.countries.offered}
              filter={view.countries.filter}
              t={tc}
            />
          )}
        </FilterPanel>
      )}
      <TableBody>
        {kept.note && <ListNote>{kept.note}</ListNote>}
        <TableChoicesRow>
          <Choices label={t("sortBy")} current={view.sorts.current} choices={view.sorts.choices} />
          {view.sizes && (
            <Choices
              label={t("perPage")}
              current={view.sizes.current}
              choices={view.sizes.choices}
              end
            />
          )}
        </TableChoicesRow>
        {letterLabel && (
          <LetterBar
            t={t}
            label={letterLabel}
            current={view.letters.current}
            available={view.letters.available}
            hrefFor={view.letters.hrefFor}
          />
        )}
        <Pagination
          label={t("pages")}
          page={view.pages.page}
          pages={view.pages.pages}
          hrefFor={view.pages.hrefFor}
          t={t}
        />
        {view.emptyNote ? (
          <ListNote>{view.emptyNote}</ListNote>
        ) : (
          <DrillList
            key={view.rangeKey}
            rows={view.rows}
            start={view.start}
            numbered={view.numbered}
          />
        )}
        <Pagination
          label={t("pagesAfter")}
          page={view.pages.page}
          pages={view.pages.pages}
          hrefFor={view.pages.hrefFor}
          t={t}
        />
      </TableBody>
    </TableStack>
  );
}

export function ShowTableLoading() {
  return (
    <LoadingPage layout="table">
      <SkeletonGrid rows={2} variant="line" width="controls" />
      <SkeletonGrid rows={12} variant="line" />
    </LoadingPage>
  );
}
