import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { Choices, Pagination } from "@/list/table-controls";
import type { TableText } from "@/list/table-controls.helpers";
import { liveBandsView } from "@/live/live-bands.helpers";
import type { LiveSeries } from "@/live/queries";
import type { SearchParams } from "@/shared/urls";

/** The Live page's bands, paged apart from its concerts. */
export async function LiveBands({
  bands,
  searchParams,
}: {
  bands: LiveSeries[];
  /** Awaited here, so only the list waits for the request. */
  searchParams: Promise<SearchParams>;
}) {
  const [raw, t, tt] = await Promise.all([
    searchParams,
    getTranslations(),
    getTranslations("table"),
  ]);
  return <BandPages view={liveBandsView(bands, raw, t)} t={tt} />;
}

/** One page of the bands between its page links, with the choice of page size. */
export function BandPages({ view, t }: { view: ReturnType<typeof liveBandsView>; t: TableText }) {
  return (
    <>
      {view.sizes && (
        <Choices
          label={view.sizes.label}
          current={view.sizes.current}
          choices={view.sizes.choices}
        />
      )}
      <Pagination
        label={view.pages.label}
        page={view.pages.page}
        pages={view.pages.pages}
        hrefFor={view.pages.hrefFor}
        t={t}
        scroll={false}
      />
      <DrillList numbered={false} rows={view.rows} />
      <Pagination
        label={view.pages.labelAfter}
        page={view.pages.page}
        pages={view.pages.pages}
        hrefFor={view.pages.hrefFor}
        t={t}
        scroll={false}
      />
    </>
  );
}

/** The first page of the bands, drawn ahead while the request's own page loads, with the same
 * page links and page size choice, so nothing moves when it arrives. */
export async function LiveBandsAhead({ bands }: { bands: LiveSeries[] }) {
  const [t, tt] = await Promise.all([getTranslations(), getTranslations("table")]);
  return <BandPages view={liveBandsView(bands, {}, t)} t={tt} />;
}
