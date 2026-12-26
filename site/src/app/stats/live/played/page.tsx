import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HIDDEN } from "@/live/live-seo";
import { LiveStatsPage } from "@/live/live-stats";
import { pageMetadata } from "@/seo/metadata";
import { LIVE_STATS_PLAYED_PATH, type SearchParams } from "@/shared/urls";

interface Props {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  const metadata = await pageMetadata({
    title: t("liveStats.title"),
    description: t("liveStats.intro"),
    path: LIVE_STATS_PLAYED_PATH,
  });
  return { ...metadata, ...HIDDEN };
}

export default function LiveMostPlayedStats({ searchParams }: Props) {
  return <LiveStatsPage searchParams={searchParams} tab="played" />;
}
