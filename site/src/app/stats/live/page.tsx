import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LiveStatsPage } from "@/live/live-stats";
import { pageMetadata } from "@/seo/metadata";
import { LIVE_STATS_PATH, type SearchParams } from "@/shared/urls";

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

export default function LiveHighlightsStats({ searchParams }: Props) {
  return <LiveStatsPage searchParams={searchParams} tab="highlights" />;
}
