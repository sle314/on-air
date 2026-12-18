import { getTranslations } from "next-intl/server";
import { CountryFilterForm } from "@/countries/country-filter";
import { parseCountries } from "@/countries/filter";
import { namedCountries } from "@/countries/names";
import { DrillList } from "@/drill/drill-list";
import type { ListRow } from "@/list/rows";
import { parseTable, type TableSpec, tablePage } from "@/list/table";
import { Pagination } from "@/list/table-controls";
import { LoadingPage } from "@/loading/loading-page";
import { SkeletonGrid } from "@/loading/skeleton-grid";
import { type SearchParams, withQuery } from "@/shared/urls";

export const OVERVIEW_SIZE = 10;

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
  const state = parseTable({ page: raw[param], country: raw.country, except: raw.except }, spec);
  const view = tablePage(rows, state, spec, OVERVIEW_SIZE);
  return (
    <div className="space-y-3">
      {view.total === 0 && state.countries.length > 0 ? (
        <p className="text-muted-foreground">{tc("nothing")}</p>
      ) : (
        <DrillList rows={view.rows.map(toRow)} start={view.start} numbered={numbered} />
      )}
      <Pagination
        label={label}
        page={view.page}
        pages={view.pages}
        hrefFor={(page) => overviewHref(base, raw, param, page)}
        t={t}
        scroll={false}
      />
    </div>
  );
}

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
  const filter = parseCountries(raw);
  if (offered.length === 0 && filter.countries.length === 0) return null;
  return (
    <CountryFilterForm
      action={base}
      keep={{}}
      offered={namedCountries([...offered, ...filter.countries], tc)}
      filter={filter}
      t={tc}
    />
  );
}

export function OverviewListLoading() {
  return (
    <LoadingPage>
      <SkeletonGrid rows={OVERVIEW_SIZE} variant="line" />
    </LoadingPage>
  );
}
