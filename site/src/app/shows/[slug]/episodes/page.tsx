import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { showEpisodeList } from "@/episode/queries";
import { showParams } from "@/routes/params";
import { canonical } from "@/shared/canonical";
import { type SearchParams, showSectionPath } from "@/shared/urls";
import { showFromParams } from "@/show/from-params";
import { showEpisodesPageView } from "@/show/show-page.helpers";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { EPISODE_TABLE } from "@/show/table-specs";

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
    title: t("episodes.title", { show: show.name }),
    alternates: canonical(showSectionPath(show.slug, "episodes")),
  };
}

export default async function ShowEpisodesPage({ params, searchParams }: Props) {
  const show = await showFromParams(params);
  if (!show) notFound();
  const t = await getTranslations();
  const view = showEpisodesPageView(show, t);
  return (
    <Suspense fallback={<ShowTableLoading />}>
      <ShowTable
        searchParams={searchParams}
        rows={() => showEpisodeList(show.id)}
        spec={EPISODE_TABLE}
        sortLabels={{ newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") }}
        base={view.base}
        toRow={view.toRow}
        emptyText={t("episodes.empty")}
      />
    </Suspense>
  );
}
