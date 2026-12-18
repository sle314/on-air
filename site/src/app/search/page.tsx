import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CountryFilterForm } from "@/countries/country-filter";
import { parseCountries } from "@/countries/filter";
import { namedCountries } from "@/countries/names";
import { DrillList } from "@/drill/drill-list";
import { artistRow, songRow } from "@/list/rows";
import { nameKey } from "@/search/fold";
import { type Matches, searchArtists, searchCountries, searchSongs } from "@/search/queries";
import { MAX_QUERY } from "@/search/search";
import { SectionHeading } from "@/shared/section-heading";
import type { SearchParams } from "@/shared/urls";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("search.title"), robots: { index: false } };
}

interface Props {
  searchParams: Promise<SearchParams>;
}

export default async function SearchPage({ searchParams }: Props) {
  const [t, tc, raw] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    searchParams,
  ]);
  const query = [raw.q].flat()[0]?.trim().slice(0, MAX_QUERY) ?? "";
  const filter = parseCountries(raw);
  const key = nameKey(query);
  const searchable = [...key].length >= 2;
  const [songs, artists, countries] = searchable
    ? await Promise.all([
        searchSongs(key, filter),
        searchArtists(key, filter),
        searchCountries(key),
      ])
    : [NO_MATCHES, NO_MATCHES, []];
  return (
    <div className="space-y-8">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        {query ? t("search.results", { query }) : t("search.title")}
      </h1>
      {(countries.length > 0 || filter.countries.length > 0) && (
        <CountryFilterForm
          action="/search"
          keep={{ q: query }}
          offered={namedCountries([...countries, ...filter.countries], tc)}
          filter={filter}
          t={tc}
        />
      )}
      {!searchable ? (
        <p className="text-muted-foreground">{t("search.tooShort")}</p>
      ) : songs.total === 0 && artists.total === 0 ? (
        <p className="text-muted-foreground">
          {filter.countries.length > 0 ? tc("nothing") : t("search.none")}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          {songs.total > 0 && (
            <section>
              <SectionHeading>{t("search.songs")}</SectionHeading>
              <Shown count={songs.rows.length} total={songs.total} />
              <DrillList rows={songs.rows.map((song) => songRow(song, t))} />
            </section>
          )}
          {artists.total > 0 && (
            <section>
              <SectionHeading>{t("search.artists")}</SectionHeading>
              <Shown count={artists.rows.length} total={artists.total} />
              <DrillList rows={artists.rows.map((artist) => artistRow(artist, t))} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

const NO_MATCHES: Matches<never> = { rows: [], total: 0 };

/** Says when a list shows only the first of its matches. */
async function Shown({ count, total }: { count: number; total: number }) {
  if (count === total) return null;
  const t = await getTranslations("search");
  return <p className="mb-2 text-sm text-muted-foreground">{t("shown", { count, total })}</p>;
}
