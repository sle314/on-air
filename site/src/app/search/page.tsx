import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CountryFilterForm } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import { searchRequest, searchView } from "@/search/search-page.helpers";
import {
  SearchGroup,
  SearchGroupTitle,
  SearchPageStack,
  ShownNote,
} from "@/search/search-page.style";
import { searchResults } from "@/search/search-results";
import { ListColumns, ListNote, ListPageTitle } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { SwitchLinks } from "@/shared/switch-links";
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
      {view.sources && <SwitchLinks label={view.sources.label} choices={view.sources.choices} />}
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
        view.groups.map((group) => (
          <SearchGroup key={group.key}>
            {group.title && <SearchGroupTitle>{group.title}</SearchGroupTitle>}
            <ListColumns>
              {group.lists.map((list) => (
                <section key={list.key}>
                  <SectionHeading>{list.heading}</SectionHeading>
                  {list.shown && <ShownNote>{list.shown}</ShownNote>}
                  <DrillList rows={list.rows} />
                </section>
              ))}
            </ListColumns>
          </SearchGroup>
        ))
      )}
    </SearchPageStack>
  );
}
