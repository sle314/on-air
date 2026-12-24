import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { PreviewFacts } from "@/seo/preview.helpers";
import { canonical } from "@/shared/canonical";
import type { SearchParams } from "@/shared/urls";
import { parseStatsQuery, type StatsTab, statsHref } from "@/stats/stats-query";

/** A stats tab's title and address. Only a show's unfiltered stats are worth indexing: every
 * other filter multiplies them into endless near-copies. */
export function statsMetadata(
  raw: SearchParams,
  tab: StatsTab,
  title: string,
  showSlugs: readonly string[],
): Metadata {
  const { show } = parseStatsQuery(raw);
  const filtered = Object.entries(raw).some(
    ([name, value]) => name !== "show" && [value].flat().some(Boolean),
  );
  return {
    title,
    alternates: canonical(statsHref({ show: show && showSlugs.includes(show) ? show : null }, tab)),
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}

/** The stats page's preview, the same for every filter: an image route reads no address. */
export async function statsPreview(): Promise<PreviewFacts> {
  const t = await getTranslations();
  return { kicker: t("preview.stats"), title: t("site.description"), figures: [] };
}
