import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { artistRow } from "@/list/rows";
import { showParams } from "@/routes/params";
import { type SearchParams, showSectionPath } from "@/shared/urls";
import { showFromParams } from "@/show/from-params";
import { ShowTable, ShowTableLoading } from "@/show/show-table";
import { ARTIST_TABLE } from "@/show/table-specs";
import { artistStats } from "@/stats/queries";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await showFromParams(params);
  return { title: show ? t("show.artistsTitle", { show: show.name }) : t("notFound.title") };
}

export default async function ShowArtistsPage({ params, searchParams }: Props) {
  const show = await showFromParams(params);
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
