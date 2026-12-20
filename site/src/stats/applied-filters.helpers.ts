import { type CountryText, countrySummary } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { type Picked, songLabel } from "@/stats/focus";
import { type StatsQuery, type StatsTab, statsHref } from "@/stats/stats-query";

export type AppliedMessage =
  `stats.applied.${"from" | "to" | "episodes" | "released" | "artist" | "search" | "remove" | "removeArtist"}`;

type AppliedText = Translate<AppliedMessage>;

export interface AppliedFilter {
  key: string;
  text: string;
  removeHref: string;
  removeLabel: string;
}

const CLEARED: Partial<StatsQuery> = {
  from: null,
  to: null,
  episodes: null,
  search: null,
  countries: [],
  except: false,
  genres: [],
  releasedFrom: null,
  releasedTo: null,
  artist: null,
  song: null,
};

function releasedText(query: StatsQuery, t: AppliedText) {
  const { releasedFrom: from, releasedTo: to } = query;
  if (from === null && to === null) return null;
  const range = from !== null && to !== null ? "both" : from !== null ? "from" : "to";
  return t("stats.applied.released", { range, from: String(from), to: String(to) });
}

/** Each filter set on a stats page, with a link to the page without it. A picked artist and
 * song are named as matched, falling back to the address's own text. */
export function appliedFilters(
  query: StatsQuery,
  tab: StatsTab,
  picked: Picked,
  t: AppliedText,
  tc: CountryText,
) {
  const without = (cleared: Partial<StatsQuery>) => statsHref({ ...query, ...cleared }, tab);
  const filter = (
    key: string,
    text: string,
    cleared: Partial<StatsQuery>,
    removeLabel = t("stats.applied.remove", { filter: text }),
  ): AppliedFilter => ({ key, text, removeHref: without(cleared), removeLabel });
  const released = releasedText(query, t);
  const artist = picked.artist?.name ?? query.artist;
  const song = picked.song ? songLabel(picked.song) : query.song;
  const filters = [
    query.search &&
      filter("search", t("stats.applied.search", { text: query.search }), { search: null }),
    query.from &&
      filter("from", t("stats.applied.from", { date: airDate(query.from) }), { from: null }),
    query.to && filter("to", t("stats.applied.to", { date: airDate(query.to) }), { to: null }),
    query.episodes &&
      filter("episodes", t("stats.applied.episodes", { count: query.episodes.length }), {
        episodes: null,
      }),
    query.countries.length > 0 &&
      filter("countries", countrySummary(query, tc), { countries: [], except: false }),
    ...query.genres.map((genre) =>
      filter(`genre-${genre}`, genre, { genres: query.genres.filter((kept) => kept !== genre) }),
    ),
    released && filter("released", released, { releasedFrom: null, releasedTo: null }),
    artist &&
      filter(
        "artist",
        t("stats.applied.artist", { name: artist }),
        // The song as matched, so the most played song of that title can't take its place.
        { artist: null, song },
        t("stats.applied.removeArtist", { name: artist }),
      ),
    song && filter("song", song, { song: null }),
  ].filter((each): each is AppliedFilter => Boolean(each));
  return {
    filters,
    clearAllHref: filters.length > 1 ? without(CLEARED) : null,
  };
}

/** The id of the list of filters in use, where focus goes when a link in it removes itself. */
export const APPLIED_LIST_ID = "applied-filters";
