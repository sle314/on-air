import { type CountryFilter, parseCountries } from "@/countries/filter";
import { type CountryText, namedCountries } from "@/countries/names";
import type { ArtistSummary } from "@/db/sql";
import type { Translate } from "@/i18n/index";
import { artistRow, type ListRow, type RowMessage, songRow } from "@/list/rows";
import { bandRow } from "@/live/live-index-page.helpers";
import type { LiveText } from "@/live/live-page.helpers";
import { type PlayedLiveText, playedLiveRow } from "@/live/played-live.helpers";
import type { LivePerformance, LiveSeries } from "@/live/queries";
import { nameKey } from "@/search/fold";
import type { Matches, SongMatch } from "@/search/queries";
import { MAX_QUERY } from "@/search/search";
import type { SearchResults } from "@/search/search-results";
import { firstParam, type SearchParams } from "@/shared/urls";

export const NO_MATCHES: Matches<never> = { rows: [], total: 0 };

export type SearchSource = "radio" | "live";

/** The address parameter choosing what to search: the radio's songs, or bands' concerts. */
const SOURCE_PARAM = "in";

export function searchRequest(raw: SearchParams) {
  const query = [raw.q].flat()[0]?.trim().slice(0, MAX_QUERY) ?? "";
  const key = nameKey(query);
  const source: SearchSource = firstParam(raw, SOURCE_PARAM) === "live" ? "live" : "radio";
  return {
    query,
    key,
    searchable: [...key].length >= 2,
    filter: parseCountries(raw),
    source,
    live: source === "live",
  };
}

type SourceText = Translate<"search.source" | "search.radio" | "search.live">;

/** The radio or live choice, offered only when some band's concerts are loaded. */
export function sourceChoices(
  query: string,
  source: SearchSource,
  offered: boolean,
  t: SourceText,
) {
  if (!offered) return null;
  const href = (value: SearchSource) => {
    const search = new URLSearchParams({ q: query });
    if (value === "live") search.set(SOURCE_PARAM, "live");
    return `/search?${search}`;
  };
  return {
    label: t("search.source"),
    current: source,
    choices: (["radio", "live"] as const).map((value) => ({
      value,
      text: t(`search.${value}`),
      href: href(value),
    })),
  };
}

/** What bands played that matches, as songs under the band and bands by name. */
export function liveSearchView({
  query,
  songs,
  bands,
  t,
}: {
  query: string;
  songs: LivePerformance[];
  bands: LiveSeries[];
  t: SearchText & PlayedLiveText & LiveText;
}) {
  const songMatches = { rows: songs.slice(0, LIVE_LIMIT), total: songs.length };
  const bandMatches = { rows: bands.slice(0, LIVE_LIMIT), total: bands.length };
  return {
    title: query ? t("search.results", { query }) : t("search.title"),
    emptyNote: songs.length === 0 && bands.length === 0 ? t("search.none") : null,
    songs: matchList(songMatches, (found) => playedLiveRow(found, "song", t), t),
    artists: matchList(bandMatches, (band) => bandRow(band, t), t),
  };
}

const LIVE_LIMIT = 20;

type SearchText = Translate<
  RowMessage | "search.none" | "search.shown" | "search.results" | "search.title"
>;

export function searchPageView({
  query,
  filter,
  songs,
  artists,
  countries,
  t,
  tc,
}: {
  query: string;
  filter: CountryFilter;
  songs: Matches<SongMatch>;
  artists: Matches<ArtistSummary>;
  countries: string[];
  t: SearchText;
  tc: CountryText & Translate<"nothing">;
}) {
  return {
    title: query ? t("search.results", { query }) : t("search.title"),
    countryFilter:
      countries.length > 0 || filter.countries.length > 0
        ? { keep: { q: query }, offered: namedCountries([...countries, ...filter.countries], tc) }
        : null,
    emptyNote:
      songs.total === 0 && artists.total === 0
        ? filter.countries.length > 0
          ? tc("nothing")
          : t("search.none")
        : null,
    songs: matchList(songs, songRow, t),
    artists: matchList(artists, artistRow, t),
  };
}

function matchList<T>(
  matches: Matches<T>,
  toRow: (match: T, t: SearchText) => ListRow,
  t: SearchText,
) {
  if (matches.total === 0) return null;
  const count = matches.rows.length;
  return {
    rows: matches.rows.map((match) => toRow(match, t)),
    shown: count === matches.total ? null : t("search.shown", { count, total: matches.total }),
  };
}

/** The search page as its results came back: too short to search, or the radio's or the
 * bands' matches, with the source choice when bands are loaded. */
export function searchView({
  request,
  results,
  t,
  tc,
}: {
  request: ReturnType<typeof searchRequest>;
  results: SearchResults;
  t: SearchText &
    PlayedLiveText &
    LiveText &
    SourceText &
    Translate<"search.tooShort" | "search.artists" | "liveIndex.bands">;
  tc: CountryText & Translate<"nothing">;
}) {
  // Concerts can be asked for only while some band is loaded.
  const source = request.live && results.bandsLoaded ? "live" : "radio";
  const sources = sourceChoices(request.query, source, results.bandsLoaded, t);
  if (results.kind === "none") {
    return {
      title: t("search.title"),
      sources,
      countryFilter: null,
      emptyNote: t("search.tooShort"),
      songs: null,
      artists: null,
      artistsHeading: t("search.artists"),
    };
  }
  if (results.kind === "live") {
    return {
      ...liveSearchView({ query: request.query, ...results, t }),
      sources,
      countryFilter: null,
      artistsHeading: t("liveIndex.bands"),
    };
  }
  return {
    ...searchPageView({ query: request.query, filter: request.filter, ...results, t, tc }),
    sources,
    artistsHeading: t("search.artists"),
  };
}
