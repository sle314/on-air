import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { SearchParams } from "@/shared/urls";
import { StatsPage } from "@/stats/stats-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("stats");
  return { title: t("title") };
}

export default function MostPlayedStats({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <StatsPage searchParams={searchParams} tab="played" />;
}
