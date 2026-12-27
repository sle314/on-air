import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { artistHubOf } from "@/artist/artist-hub";
import { BandStats } from "@/live/band-stats";
import { HIDDEN } from "@/live/live-seo";
import { liveParams } from "@/routes/params";
import { pageMetadata } from "@/seo/metadata";
import { artistStatsPath, type SearchParams, type StatsTab } from "@/shared/urls";
import { StatsLoading } from "@/stats/stats-frame";

interface Props {
  params: Promise<{ ref: string }>;
  searchParams: Promise<SearchParams>;
}

const TITLES = { highlights: "artist.highlightsTitle", played: "artist.playedTitle" } as const;

async function bandHubOf(params: Props["params"]) {
  const hub = await artistHubOf(params);
  return hub?.live ? { ...hub, live: hub.live } : undefined;
}

/** The route of one view of a band's concert stats: how its concerts open, close and change
 * over the years, or what it plays most. */
export function bandStatsRoute(tab: StatsTab) {
  return {
    generateStaticParams: liveParams,
    async generateMetadata({ params }: Props): Promise<Metadata> {
      const t = await getTranslations();
      const hub = await bandHubOf(params);
      if (!hub) return { title: t("notFound.title") };
      const title = t(TITLES[tab], { name: hub.name });
      const metadata = await pageMetadata({
        title,
        description: title,
        path: artistStatsPath(hub.slug, tab),
      });
      return { ...metadata, ...HIDDEN };
    },
    async Page({ params, searchParams }: Props) {
      const hub = await bandHubOf(params);
      if (!hub) notFound();
      return (
        <Suspense fallback={<StatsLoading />}>
          <BandStats band={hub.live} searchParams={searchParams} tab={tab} />
        </Suspense>
      );
    },
  };
}
