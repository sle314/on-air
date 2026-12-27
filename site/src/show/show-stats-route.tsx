import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { showParams } from "@/routes/params";
import { canonical } from "@/shared/canonical";
import { type SearchParams, type StatsTab, showStatsPath } from "@/shared/urls";
import { showFromParams } from "@/show/from-params";
import { ShowStats } from "@/show/show-stats";
import { StatsLoading } from "@/stats/stats-frame";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

const TITLES = { highlights: "show.highlightsTitle", played: "show.playedTitle" } as const;

/** The route of one view of a show's stats: its two views differ only in what they list. */
export function showStatsRoute(tab: StatsTab) {
  return {
    generateStaticParams: showParams,
    async generateMetadata({ params }: Props): Promise<Metadata> {
      const t = await getTranslations();
      const show = await showFromParams(params);
      if (!show) return { title: t("notFound.title") };
      return {
        title: t(TITLES[tab], { show: show.name }),
        alternates: canonical(showStatsPath(show.slug, tab)),
      };
    },
    async Page({ params, searchParams }: Props) {
      const show = await showFromParams(params);
      if (!show) notFound();
      return (
        <Suspense fallback={<StatsLoading />}>
          <ShowStats show={show} searchParams={searchParams} tab={tab} />
        </Suspense>
      );
    },
  };
}
