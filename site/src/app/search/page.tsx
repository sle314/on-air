import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CountryFilterForm } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import { Choices } from "@/list/table-controls";
import { searchRequest, searchView } from "@/search/search-page.helpers";
import { SearchPageStack, ShownNote } from "@/search/search-page.style";
import { searchResults } from "@/search/search-results";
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
  const request = searchRequest(raw);
  const view = searchView({ request, results: await searchResults(request), t, tc });
  return (
    <SearchPageStack>
      <ListPageTitle>{view.title}</ListPageTitle>
      {view.sources && (
        <Choices
          label={view.sources.label}
          current={view.sources.current}
          choices={view.sources.choices}
        />
      )}
      {view.countryFilter && (
        <CountryFilterForm
          action="/search"
          keep={view.countryFilter.keep}
          offered={view.countryFilter.offered}
          filter={request.filter}
          t={tc}
        />
      )}
      {view.emptyNote ? (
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
              <SectionHeading>{view.artistsHeading}</SectionHeading>
              {view.artists.shown && <ShownNote>{view.artists.shown}</ShownNote>}
              <DrillList rows={view.artists.rows} />
            </section>
          )}
        </ListColumns>
      )}
    </SearchPageStack>
  );
}
