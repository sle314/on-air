import type { StatsScope } from "@/db/scope";
import type { DateRange } from "@/shared/date-range";
import { type ScopeEpisode, scopeEpisodes } from "@/stats/queries";

export interface CountedScope {
  /** The analysed episodes of the show in the range, newest first. */
  inRange: ScopeEpisode[];
  /** The picks still in the range, or null when the whole range counts. */
  episodes: number[] | null;
  counted: StatsScope;
}

/** What a show's stats count for a range and picked episodes. Picks the range leaves out
 * (or that aren't the show's) are dropped, so what's counted and what the picker says agree;
 * with none left, the whole range counts. The range ends are moved in to the air days of its
 * first and last episode, so ranges holding the same episodes share one cached result. */
export async function countedScope(
  show: number,
  from: string | undefined,
  to: string | undefined,
  picked: readonly number[] | null | undefined,
): Promise<CountedScope> {
  const inRange = await scopeEpisodes({ series: show, from, to });
  const inRangeIds = new Set(inRange.map((episode) => episode.id));
  const stillPicked = picked?.filter((id) => inRangeIds.has(id)) ?? [];
  const episodes = stillPicked.length > 0 ? stillPicked : null;
  const range = { series: show, ...snapped(inRange, from, to) };
  return { inRange, episodes, counted: episodes ? { ...range, episodes } : range };
}

function snapped(inRange: ScopeEpisode[], from: string | undefined, to: string | undefined) {
  const newest = inRange[0]?.airDate;
  const oldest = inRange.at(-1)?.airDate;
  if (newest === undefined || oldest === undefined) return { from, to };
  return {
    from: from === undefined ? undefined : oldest,
    to: to === undefined ? undefined : newest,
  };
}

/** What a show's table counts over a range of air dates, its ends moved in to episodes. */
export async function showRangeScope(show: number, range: DateRange): Promise<StatsScope> {
  const { counted } = await countedScope(
    show,
    range.from ?? undefined,
    range.to ?? undefined,
    null,
  );
  return counted;
}
