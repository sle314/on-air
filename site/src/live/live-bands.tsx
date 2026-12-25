import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { Choices, Pagination } from "@/list/table-controls";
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
  const view = liveBandsView(bands, raw, t);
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
        t={tt}
        scroll={false}
      />
      <DrillList numbered={false} rows={view.rows} />
      <Pagination
        label={view.pages.labelAfter}
        page={view.pages.page}
        pages={view.pages.pages}
        hrefFor={view.pages.hrefFor}
        t={tt}
        scroll={false}
      />
    </>
  );
}
