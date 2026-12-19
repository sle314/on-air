import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { showParams } from "@/routes/params";
import { canonical } from "@/shared/canonical";
import { type SearchParams, showSectionPath } from "@/shared/urls";
import { showFromParams } from "@/show/from-params";
import { showArtistsPageView } from "@/show/show-page.helpers";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { ARTIST_TABLE } from "@/show/table-specs";
import { showRangeScope } from "@/stats/counted-scope";
import { artistStats } from "@/stats/queries";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await showFromParams(params);
  if (!show) return { title: t("notFound.title") };
  // Sorted, paged and filtered copies all point here; searchParams would block the prerender.
  return {
    title: t("show.artistsTitle", { show: show.name }),
    alternates: canonical(showSectionPath(show.slug, "artists")),
  };
}

export default async function ShowArtistsPage({ params, searchParams }: Props) {
  const show = await showFromParams(params);
  if (!show) notFound();
  const t = await getTranslations();
  const view = showArtistsPageView(show, t);
  return (
    <Suspense fallback={<ShowTableLoading />}>
      <ShowTable
        searchParams={searchParams}
        rows={async (range) => artistStats(await showRangeScope(show.id, range))}
        spec={ARTIST_TABLE}
        sortLabels={{
          plays: t("table.sorts.plays"),
          recent: t("table.sorts.recent"),
          name: t("table.sorts.name"),
        }}
        letterLabel={t("table.byName")}
        base={view.base}
        toRow={view.toRow}
        emptyText={view.emptyText}
      />
    </Suspense>
  );
}
