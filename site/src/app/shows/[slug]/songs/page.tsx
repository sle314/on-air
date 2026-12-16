import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { songRow } from "@/list/rows";
import { type SearchParams, SONG_TABLE } from "@/list/table";
import { decoded, showSectionPath } from "@/shared/urls";
import { getShow, showParams } from "@/show/queries";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { songStats } from "@/stats/queries";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await getShow(decoded((await params).slug));
  return { title: show ? t("show.songsTitle", { show: show.name }) : t("notFound.title") };
}

export default async function ShowSongsPage({ params, searchParams }: Props) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const t = await getTranslations();
  return (
    <Suspense fallback={<ShowTableLoading />}>
      <ShowTable
        searchParams={searchParams}
        rows={songStats({ show: show.id })}
        spec={SONG_TABLE}
        sortLabels={{
          plays: t("table.sorts.plays"),
          recent: t("table.sorts.recent"),
          title: t("table.sorts.title"),
          artist: t("table.sorts.artist"),
        }}
        letterLabel={t("table.byArtist")}
        base={showSectionPath(show.slug, "songs")}
        toRow={(song) => songRow(song, t, { show: show.id })}
        emptyText={show.analysed === 0 ? t("show.notAnalysed") : t("show.noSongs")}
      />
    </Suspense>
  );
}
