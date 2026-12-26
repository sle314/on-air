import { countryChoices } from "@/countries/country-filter.helpers";
import { parseCountries } from "@/countries/filter";
import type { CountryText } from "@/countries/names";
import type { ArtistSummary } from "@/db/sql";
import type { Translate } from "@/i18n/index";
import { artistRow, type ListRow, type RowMessage, songRow } from "@/list/rows";
import type { LiveText } from "@/live/concerts.helpers";
import { bandRow } from "@/live/live-index-page.helpers";
import { type PlayedLiveText, playedLiveRow } from "@/live/played-live.helpers";
import type { LivePerformance, LiveSeries } from "@/live/queries";
import { nameKey } from "@/search/fold";
import type { Matches, SongMatch } from "@/search/queries";
import { MAX_QUERY } from "@/search/search";
import type { SearchResults } from "@/search/search-results";
import { firstParam, type SearchParams } from "@/shared/urls";

export const NO_MATCHES: Matches<never> = { rows: [], total: 0 };

const SOURCES = ["all", "live", "radio"] as const;
type SearchSource = (typeof SOURCES)[number];

/** The address parameter narrowing a search to bands' concerts or to the radio. */
const SOURCE_PARAM = "in";

export function searchRequest(raw: SearchParams) {
  const query = [raw.q].flat()[0]?.trim().slice(0, MAX_QUERY) ?? "";
  const key = nameKey(query);
  const asked = firstParam(raw, SOURCE_PARAM);
  return {
    query,
    key,
    searchable: [...key].length >= 2,
    filter: parseCountries(raw),
    source: SOURCES.find((source) => source === asked) ?? "all",
  };
}

type SourceText = Translate<"search.source" | "search.all" | "search.radio" | "search.live">;

/** Everything, concerts or the radio, offered only when some band's concerts are loaded. */
function sourceChoices(query: string, source: SearchSource, offered: boolean, t: SourceText) {
  if (!offered) return null;
  const href = (value: SearchSource) => {
    const search = new URLSearchParams({ q: query });
    if (value !== "all") search.set(SOURCE_PARAM, value);
    return `/search?${search}`;
  };
  return {
    label: t("search.source"),
    choices: SOURCES.map((value) => ({
      key: value,
      icon: value,
      text: t(`search.${value}`),
      href: href(value),
      current: value === source,
    })),
  };
}

const LIVE_LIMIT = 20;

type SearchText = Translate<
  | RowMessage
  | "search.none"
  | "search.shown"
  | "search.results"
  | "search.title"
  | "search.tooShort"
  | "search.artists"
  | "search.songs"
  | "search.liveSongs"
  | "liveIndex.bands"
> &
  PlayedLiveText &
  LiveText &
  SourceText;

type MatchList = NonNullable<ReturnType<typeof matchList>> & { key: string; heading: string };

function listed<T>(
  key: string,
  heading: string,
  matches: Matches<T>,
  toRow: (match: T) => ListRow,
  t: SearchText,
): MatchList[] {
  const list = matchList(matches, toRow, t);
  return list ? [{ key, heading, ...list }] : [];
}

/** What bands played that matches: bands by name, then songs under the band that played them. */
function liveLists(found: LiveFound, t: SearchText): MatchList[] {
  const top = <T>(rows: T[]) => ({ rows: rows.slice(0, LIVE_LIMIT), total: rows.length });
  return [
    ...listed("bands", t("liveIndex.bands"), top(found.bands), (band) => bandRow(band, t), t),
    ...listed(
      "live-songs",
      t("search.liveSongs"),
      top(found.songs),
      (song) => playedLiveRow(song, "song", t),
      t,
    ),
  ];
}

function radioLists(found: RadioFound, t: SearchText): MatchList[] {
  return [
    ...listed("artists", t("search.artists"), found.artists, (artist) => artistRow(artist, t), t),
    ...listed("songs", t("search.songs"), found.songs, (song) => songRow(song, t), t),
  ];
}

function matchList<T>(matches: Matches<T>, toRow: (match: T) => ListRow, t: SearchText) {
  if (matches.total === 0) return null;
  const count = matches.rows.length;
  return {
    rows: matches.rows.map(toRow),
    shown: count === matches.total ? null : t("search.shown", { count, total: matches.total }),
  };
}

type LiveFound = { songs: LivePerformance[]; bands: LiveSeries[] };
type RadioFound = {
  songs: Matches<SongMatch>;
  artists: Matches<ArtistSummary>;
  countries: string[];
};

/** The search page as its results came back: too short to search, or the matches in concerts
 * and on the radio, concerts first, each with artists before songs; with the source choice
 * when bands are loaded, and the country filter when the radio was searched. */
export function searchView({
  request,
  results,
  t,
  tc,
}: {
  request: ReturnType<typeof searchRequest>;
  results: SearchResults;
  t: SearchText;
  tc: CountryText & Translate<"nothing">;
}) {
  // Concerts can be asked for only while some band is loaded.
  const source = results.bandsLoaded ? request.source : "radio";
  const sources = sourceChoices(request.query, source, results.bandsLoaded, t);
  const title = request.query ? t("search.results", { query: request.query }) : t("search.title");
  if (results.kind === "none") {
    return { title, sources, countryFilter: null, emptyNote: t("search.tooShort"), groups: [] };
  }
  const titled = source === "all";
  const groups = [
    results.live && {
      key: "live",
      title: titled ? t("search.live") : null,
      lists: liveLists(results.live, t),
    },
    results.radio && {
      key: "radio",
      title: titled ? t("search.radio") : null,
      lists: radioLists(results.radio, t),
    },
  ].filter((group) => group && group.lists.length > 0);
  const choices = results.radio && countryChoices(results.radio.countries, request.filter, tc);
  const keep: Record<string, string> = { q: request.query };
  if (source === "radio") keep[SOURCE_PARAM] = "radio";
  const filtered = request.filter.countries.length > 0;
  return {
    title,
    sources,
    countryFilter: choices ? { keep, offered: choices.offered } : null,
    emptyNote:
      groups.length === 0 ? (filtered && results.radio ? tc("nothing") : t("search.none")) : null,
    groups: groups.flatMap((group) => (group ? [group] : [])),
  };
}
