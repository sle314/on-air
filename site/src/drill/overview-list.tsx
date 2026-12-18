import { getTranslations } from "next-intl/server";
import { CountryFilterForm } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import {
  OVERVIEW_SIZE,
  overviewCountryFilterView,
  overviewListView,
} from "@/drill/overview-list.helpers";
import { OverviewListStack } from "@/drill/overview-list.style";
import type { ListRow } from "@/list/rows";
import type { TableSpec } from "@/list/table";
import { Pagination } from "@/list/table-controls";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { ListNote } from "@/shared/list-page";
import type { SearchParams } from "@/shared/urls";

interface Props<Row, Sort extends string> {
  /** Awaited here, so only the list waits for the request and the page around it is built ahead. */
  searchParams: Promise<SearchParams>;
  /** The search parameter holding this list's page, so each list on a page keeps its own. */
  param: string;
  base: string;
  rows: Row[];
  spec: TableSpec<Row, Sort>;
  toRow: (row: Row) => ListRow;
  numbered?: boolean;
  label: string;
}

/** One of an overview's lists, in its default order, kept to the address's countries and paged
 * in place. */
export async function OverviewList<Row, Sort extends string>({
  searchParams,
  param,
  base,
  rows,
  spec,
  toRow,
  numbered = true,
  label,
}: Props<Row, Sort>) {
  const [raw, t, tc] = await Promise.all([
    searchParams,
    getTranslations("table"),
    getTranslations("countries"),
  ]);
  const view = overviewListView({ raw, param, base, rows, spec, toRow });
  return (
    <OverviewListStack>
      {view.nothingFromCountries ? (
        <ListNote>{tc("nothing")}</ListNote>
      ) : (
        <DrillList rows={view.rows} start={view.start} numbered={numbered} />
      )}
      <Pagination
        label={label}
        page={view.page}
        pages={view.pages}
        hrefFor={view.hrefFor}
        t={t}
        scroll={false}
      />
    </OverviewListStack>
  );
}

/** The country filter for an overview's lists; picking countries starts each list over. */
export async function OverviewCountryFilter({
  searchParams,
  base,
  offered,
}: {
  searchParams: Promise<SearchParams>;
  base: string;
  offered: string[];
}) {
  const [raw, tc] = await Promise.all([searchParams, getTranslations("countries")]);
  const view = overviewCountryFilterView(raw, offered, tc);
  if (!view) return null;
  return (
    <CountryFilterForm action={base} keep={{}} offered={view.offered} filter={view.filter} t={tc} />
  );
}

export function OverviewListLoading() {
  return (
    <LoadingPage>
      <SkeletonGrid rows={OVERVIEW_SIZE} variant="line" />
    </LoadingPage>
  );
}
