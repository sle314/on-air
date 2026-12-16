import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { artistRow } from "@/list/rows";
import { ARTIST_TABLE, type SearchParams } from "@/list/table";
import { decoded, showSectionPath } from "@/shared/urls";
import { getShow, showParams } from "@/show/queries";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { artistStats } from "@/stats/queries";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await getShow(decoded((await params).slug));
  return { title: show ? t("show.artistsTitle", { show: show.name }) : t("notFound.title") };
}

export default async function ShowArtistsPage({ params, searchParams }: Props) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const t = await getTranslations();
  return (
    <Suspense fallback={<ShowTableLoading />}>
      <ShowTable
        searchParams={searchParams}
        rows={artistStats({ show: show.id })}
        spec={ARTIST_TABLE}
        sortLabels={{
          plays: t("table.sorts.plays"),
          recent: t("table.sorts.recent"),
          name: t("table.sorts.name"),
        }}
        letterLabel={t("table.byName")}
        base={showSectionPath(show.slug, "artists")}
        toRow={(artist) => artistRow(artist, t, { show: show.id })}
        emptyText={show.analysed === 0 ? t("show.notAnalysed") : t("show.noArtists")}
      />
    </Suspense>
  );
}
