import { getTranslations } from "next-intl/server";
import { CountryFilterForm, namedCountries } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import type { ListRow } from "@/list/rows";
import {
  isRanking,
  PAGE_SIZES,
  parseTable,
  type TableSpec,
  type TableState,
  tableHref,
  tablePage,
} from "@/list/table";
import { Choices, LetterBar, Pagination } from "@/list/table-controls";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import type { SearchParams } from "@/shared/urls";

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
  const state = parseTable(raw, spec);
  const view = tablePage(all, state, spec);
  if (view.empty) return <p className="text-muted-foreground">{emptyText}</p>;
  const href = (change: Partial<TableState<Sort>>) => tableHref(base, state, change, spec);
  const pagination = (label: string) => (
    <Pagination
      label={label}
      page={view.page}
      pages={view.pages}
      hrefFor={(page) => href({ page })}
      t={t}
    />
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Choices
          label={t("sortBy")}
          current={state.sort}
          choices={spec.sorts.map((sort) => ({
            value: sort,
            text: sortLabels[sort],
            href: href({ sort }),
          }))}
        />
        {all.length > PAGE_SIZES[0] && (
          <Choices
            label={t("perPage")}
            current={String(state.size)}
            choices={PAGE_SIZES.map((size) => ({
              value: String(size),
              text: String(size),
              href: href({ size }),
            }))}
            className="ml-auto"
          />
        )}
      </div>
      {(view.countries.length > 0 || state.countries.length > 0) && (
        <CountryFilterForm
          action={base}
          keep={{
            ...(state.sort === spec.sorts[0] ? {} : { sort: state.sort }),
            ...(state.size === PAGE_SIZES[0] ? {} : { size: String(state.size) }),
          }}
          offered={namedCountries(view.countries, tc)}
          filter={state}
          t={tc}
        />
      )}
      {letterLabel && (
        <LetterBar
          t={t}
          label={letterLabel}
          current={state.letter}
          available={view.letters}
          hrefFor={(letter) => href({ letter })}
        />
      )}
      {pagination(t("pages"))}
      {view.total === 0 ? (
        <p className="text-muted-foreground">
          {view.matched === 0 ? tc("nothing") : t("emptyLetter")}
        </p>
      ) : (
        <DrillList
          rows={view.rows.map(toRow)}
          start={view.start}
          numbered={isRanking(state, spec)}
        />
      )}
      {pagination(t("pagesAfter"))}
    </div>
  );
}

export function ShowTableLoading() {
  return (
    <LoadingPage className="space-y-4">
      <SkeletonGrid rows={2} variant="line" className="w-80" />
      <SkeletonGrid rows={12} variant="line" />
    </LoadingPage>
  );
}
