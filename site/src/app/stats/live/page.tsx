import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BandHighlightsLoading } from "@/live/band-highlights-section";
import { LiveStats } from "@/live/live-stats";
import { LiveStatsStack } from "@/live/live-stats-page.style";
import { pageMetadata } from "@/seo/metadata";
import { ListPageHeader } from "@/shared/list-page";
import { SwitchLinks } from "@/shared/switch-links";
import { LIVE_STATS_PATH, type SearchParams } from "@/shared/urls";
import { statsSwitch } from "@/stats/stats-switch.helpers";

interface Props {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata({
    title: t("liveStats.title"),
    description: t("liveStats.intro"),
    path: LIVE_STATS_PATH,
  });
}

/** A band's live highlights, the band picked by name rather than from its page. */
export default async function LiveStatsPage({ searchParams }: Props) {
  const t = await getTranslations();
  const switched = statsSwitch("live", t);
  return (
    <LiveStatsStack>
      <ListPageHeader title={t("liveStats.title")} intro={t("liveStats.intro")} />
      <SwitchLinks label={switched.label} choices={switched.choices} />
      <Suspense fallback={<BandHighlightsLoading />}>
        <LiveStats searchParams={searchParams} />
      </Suspense>
    </LiveStatsStack>
  );
}
