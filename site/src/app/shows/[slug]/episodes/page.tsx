import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { showEpisodeList } from "@/episode/queries";
import { episodeRow } from "@/list/rows";
import { EPISODE_TABLE, type SearchParams } from "@/list/table";
import { decoded, showSectionPath } from "@/shared/urls";
import { getShow, showParams } from "@/show/queries";
import { ShowTable, ShowTableLoading } from "@/show/show-table";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await getShow(decoded((await params).slug));
  return { title: show ? t("episodes.title", { show: show.name }) : t("notFound.title") };
}

export default async function ShowEpisodesPage({ params, searchParams }: Props) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const t = await getTranslations();
  return (
    <Suspense fallback={<ShowTableLoading />}>
      <ShowTable
        searchParams={searchParams}
        rows={showEpisodeList(show.id)}
        spec={EPISODE_TABLE}
        sortLabels={{ newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") }}
        base={showSectionPath(show.slug, "episodes")}
        toRow={(episode) => episodeRow(episode, t, { show: show.id, showName: show.name })}
        emptyText={t("episodes.empty")}
      />
    </Suspense>
  );
}
