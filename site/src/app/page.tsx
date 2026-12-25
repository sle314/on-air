import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { latestEpisodes } from "@/episode/queries";
import { homePageView, LATEST_EPISODE_COUNT } from "@/home/home-page.helpers";
import { EntryGrid, EntryLink, EntryText, EntryTitle } from "@/home/home-page.style";
import { SearchBox } from "@/search/search-box";
import { canonical } from "@/shared/canonical";
import { ListNote, ListPage, ListPageHeader } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";

export const metadata: Metadata = { alternates: canonical("/") };

export default async function HomePage() {
  const t = await getTranslations();
  const view = homePageView(await latestEpisodes(LATEST_EPISODE_COUNT), t);
  return (
    <ListPage>
      <ListPageHeader title={t("site.name")} intro={t("site.description")} />
      <SearchBox label={t("home.searchLabel")} searching={t("search.searching")} wide />
      <EntryGrid>
        {view.entries.map((entry) => (
          <EntryLink key={entry.key} href={entry.href}>
            <EntryTitle>{entry.title}</EntryTitle>
            <EntryText>{entry.text}</EntryText>
          </EntryLink>
        ))}
      </EntryGrid>
      <SectionHeading>{t("show.latestEpisodes")}</SectionHeading>
      {view.empty ? (
        <ListNote>{t("home.empty")}</ListNote>
      ) : (
        <DrillList numbered={false} rows={view.rows} />
      )}
    </ListPage>
  );
}
