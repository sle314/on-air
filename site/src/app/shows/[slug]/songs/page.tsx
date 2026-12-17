import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { songRow } from "@/list/rows";
import { showParams } from "@/routes/params";
import { type SearchParams, showSectionPath } from "@/shared/urls";
import { showFromParams } from "@/show/from-params";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { SONG_TABLE } from "@/show/table-specs";
import { songStats } from "@/stats/queries";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await showFromParams(params);
  return { title: show ? t("show.songsTitle", { show: show.name }) : t("notFound.title") };
}

export default async function ShowSongsPage({ params, searchParams }: Props) {
  const show = await showFromParams(params);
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
