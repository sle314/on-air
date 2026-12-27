import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { canonical } from "@/shared/canonical";
import { STATS_PATH } from "@/shared/urls";
import { StatsPage } from "@/stats/stats-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("stats");
  return { title: t("title"), alternates: canonical(STATS_PATH) };
}

export default StatsPage;
