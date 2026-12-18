import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CountryFilterForm } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import { searchArtists, searchCountries, searchSongs } from "@/search/queries";
import { NO_MATCHES, searchPageView, searchRequest } from "@/search/search-page.helpers";
import { SearchPageStack, ShownNote } from "@/search/search-page.style";
import { ListColumns, ListNote, ListPageTitle } from "@/shared/list-page";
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
  const { query, key, searchable, filter } = searchRequest(raw);
  const [songs, artists, countries] = searchable
    ? await Promise.all([
        searchSongs(key, filter),
        searchArtists(key, filter),
        searchCountries(key),
      ])
    : [NO_MATCHES, NO_MATCHES, []];
  const view = searchPageView({ query, filter, songs, artists, countries, t, tc });
  return (
    <SearchPageStack>
      <ListPageTitle>{query ? t("search.results", { query }) : t("search.title")}</ListPageTitle>
      {view.countryFilter && (
        <CountryFilterForm
          action="/search"
          keep={view.countryFilter.keep}
          offered={view.countryFilter.offered}
          filter={filter}
          t={tc}
        />
      )}
      {!searchable ? (
        <ListNote>{t("search.tooShort")}</ListNote>
      ) : view.emptyNote ? (
        <ListNote>{view.emptyNote}</ListNote>
      ) : (
        <ListColumns>
          {view.songs && (
            <section>
              <SectionHeading>{t("search.songs")}</SectionHeading>
              {view.songs.shown && <ShownNote>{view.songs.shown}</ShownNote>}
              <DrillList rows={view.songs.rows} />
            </section>
          )}
          {view.artists && (
            <section>
              <SectionHeading>{t("search.artists")}</SectionHeading>
              {view.artists.shown && <ShownNote>{view.artists.shown}</ShownNote>}
              <DrillList rows={view.artists.rows} />
            </section>
          )}
        </ListColumns>
      )}
    </SearchPageStack>
  );
}
