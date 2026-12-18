import { getTranslations } from "next-intl/server";
import { CountryFilterForm } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import type { ListRow } from "@/list/rows";
import type { TableSpec } from "@/list/table";
import { Choices, LetterBar, Pagination } from "@/list/table-controls";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { ListNote } from "@/shared/list-page";
import type { SearchParams } from "@/shared/urls";
import { showTableView } from "@/show/show-table.helpers";
import { TableChoicesRow, TableStack } from "@/show/show-table.style";

interface Props<Row, Sort extends string> {
  /** Awaited here, so only the table waits for the request and the page around it is built ahead. */
  searchParams: Promise<SearchParams>;
  rows: Promise<Row[]>;
  spec: TableSpec<Row, Sort>;
  sortLabels: Record<Sort, string>;
  /** Says what the letters file rows by; a table without letters has none. */
  letterLabel?: string;
  base: string;
  toRow: (row: Row) => ListRow;
  emptyText: string;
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
}: Props<Row, Sort>) {
  const [raw, all, t, tc] = await Promise.all([
    searchParams,
    rows,
    getTranslations("table"),
    getTranslations("countries"),
  ]);
  const view = showTableView({ raw, all, spec, sortLabels, base, toRow }, tc);
  if (view.empty) return <ListNote>{emptyText}</ListNote>;
  return (
    <TableStack>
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
      {view.countries && (
        <CountryFilterForm
          action={base}
          keep={view.countries.keep}
          offered={view.countries.offered}
          filter={view.countries.filter}
          t={tc}
        />
      )}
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
      {view.nothingShown ? (
        <ListNote>{view.nothingFromCountries ? tc("nothing") : t("emptyLetter")}</ListNote>
      ) : (
        <DrillList rows={view.rows} start={view.start} numbered={view.numbered} />
      )}
      <Pagination
        label={t("pagesAfter")}
        page={view.pages.page}
        pages={view.pages.pages}
        hrefFor={view.pages.hrefFor}
        t={t}
      />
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
