import {
  artistStatsPath,
  LIVE_STATS_PATH,
  STATS_PATH,
  type StatsTab,
  showStatsPath,
} from "@/shared/urls";

const OLD_PAGES: Record<string, { param: string; tab: StatsTab; pathOf: typeof showStatsPath }> = {
  [STATS_PATH]: { param: "show", tab: "highlights", pathOf: showStatsPath },
  [`${STATS_PATH}/played`]: { param: "show", tab: "played", pathOf: showStatsPath },
  [LIVE_STATS_PATH]: { param: "band", tab: "highlights", pathOf: artistStatsPath },
  [`${LIVE_STATS_PATH}/played`]: { param: "band", tab: "played", pathOf: artistStatsPath },
};

/** Where an address of the stats pages that named a show or band now lives: that show's or
 * band's own stats tab, its other filters kept. The pages left only pick one. */
export function statsRedirect(pathname: string, search: URLSearchParams): string | null {
  const old = OLD_PAGES[pathname];
  if (!old) return null;
  const slug = search.get(old.param);
  const kept = new URLSearchParams(search);
  kept.delete(old.param);
  const query = kept.size > 0 ? `?${kept}` : "";
  if (slug) return `${old.pathOf(slug, old.tab)}${query}`;
  return old.tab === "played" ? pathname.slice(0, -"/played".length) : null;
}
