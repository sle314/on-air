import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { creditedArtistSlugs } from "@/artist/queries";
import { CONCERT_TABLE, livePageView } from "@/live/live-page.helpers";
import { LiveArtistLink, LiveStack } from "@/live/live-page.style";
import { liveMetadata } from "@/live/live-seo";
import { concertList, liveSeriesOf } from "@/live/queries";
import { liveParams } from "@/routes/params";
import { DetailFacts, DetailHeader, DetailPage } from "@/shared/detail-page";
import { decoded, type SearchParams } from "@/shared/urls";
import { ShowTable, ShowTableLoading } from "@/show/show-table";

interface Props {
  params: Promise<{ ref: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = liveParams;

const seriesOf = async (params: Props["params"]) => liveSeriesOf(decoded((await params).ref));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const series = await seriesOf(params);
  if (!series) return { title: t("notFound.title") };
  return liveMetadata(series);
}

export default async function LivePage({ params, searchParams }: Props) {
  const series = await seriesOf(params);
  if (!series) notFound();
  const [t, tc, artists] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    creditedArtistSlugs(),
  ]);
  const view = livePageView(series, artists, t, tc);
  return (
    <DetailPage>
      <DetailHeader
        picture={null}
        above={
          view.artist && <LiveArtistLink href={view.artist.href}>{view.artist.name}</LiveArtistLink>
        }
        title={view.title}
      >
        {view.facts && <DetailFacts>{view.facts}</DetailFacts>}
      </DetailHeader>
      <LiveStack>
        <Suspense fallback={<ShowTableLoading />}>
          <ShowTable
            searchParams={searchParams}
            rows={() => concertList(series.id)}
            spec={CONCERT_TABLE}
            sortLabels={view.sortLabels}
            base={view.base}
            toRow={view.toRow}
            emptyText={view.emptyText}
          />
        </Suspense>
      </LiveStack>
    </DetailPage>
  );
}
