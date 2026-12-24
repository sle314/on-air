import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { SearchParams } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { statsMetadata } from "@/stats/stats-metadata";
import { StatsPage } from "@/stats/stats-view";

interface Props {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [t, raw, shows] = await Promise.all([getTranslations("stats"), searchParams, listShows()]);
  return statsMetadata(
    raw,
    "highlights",
    t("highlightsTitle"),
    shows.map((show) => show.slug),
  );
}

export default function StatsHighlights({ searchParams }: Props) {
  return <StatsPage searchParams={searchParams} tab="highlights" />;
}
