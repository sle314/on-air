import { type CountryFilter, parseCountries } from "@/countries/filter";
import { type CountryText, namedCountries } from "@/countries/names";
import type { ArtistSummary } from "@/db/sql";
import type { Translate } from "@/i18n/index";
import { artistRow, type ListRow, type RowMessage, songRow } from "@/list/rows";
import { nameKey } from "@/search/fold";
import type { Matches, SongMatch } from "@/search/queries";
import { MAX_QUERY } from "@/search/search";
import type { SearchParams } from "@/shared/urls";

export const NO_MATCHES: Matches<never> = { rows: [], total: 0 };

export function searchRequest(raw: SearchParams) {
  const query = [raw.q].flat()[0]?.trim().slice(0, MAX_QUERY) ?? "";
  const key = nameKey(query);
  return { query, key, searchable: [...key].length >= 2, filter: parseCountries(raw) };
}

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
