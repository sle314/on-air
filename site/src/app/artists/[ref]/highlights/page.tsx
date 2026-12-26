import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ArtistHeader } from "@/artist/artist-header";
import { artistHubOf } from "@/artist/artist-hub";
import { BandStats } from "@/live/band-stats";
import { HIDDEN } from "@/live/live-seo";
import { liveParams } from "@/routes/params";
import { pageMetadata } from "@/seo/metadata";
import { DetailPage } from "@/shared/detail-page";
import { artistHighlightsPath, type SearchParams } from "@/shared/urls";
import { StatsLoading } from "@/stats/stats-frame";

interface Props {
  params: Promise<{ ref: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = liveParams;

async function bandHubOf(params: Props["params"]) {
  const hub = await artistHubOf(params);
  return hub?.live ? { ...hub, live: hub.live } : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const hub = await bandHubOf(params);
  if (!hub) return { title: t("notFound.title") };
  const title = t("artist.highlightsTitle", { name: hub.name });
  const metadata = await pageMetadata({
    title,
    description: title,
    path: artistHighlightsPath(hub.slug),
  });
  return { ...metadata, ...HIDDEN };
}

/** A band's live highlights: how its concerts open, close and change over the years. */
export default async function ArtistHighlightsPage({ params, searchParams }: Props) {
  const hub = await bandHubOf(params);
  if (!hub) notFound();
  return (
    <DetailPage>
      <ArtistHeader hub={hub} tab="highlights" />
      <Suspense fallback={<StatsLoading />}>
        <HighlightsTab hub={hub} searchParams={searchParams} />
      </Suspense>
    </DetailPage>
  );
}

async function HighlightsTab({
  hub,
  searchParams,
}: {
  hub: NonNullable<Awaited<ReturnType<typeof bandHubOf>>>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <BandStats
      band={hub.live}
      raw={await searchParams}
      searchParams={searchParams}
      base={artistHighlightsPath(hub.slug)}
      bandSlug={null}
      tabs={null}
    />
  );
}
