import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DrillList } from "@/drill/drill-list";
import { latestEpisodes } from "@/episode/queries";
import { homePageView, LATEST_EPISODE_COUNT } from "@/home/home-page.helpers";
import {
  EntryGrid,
  EntryLink,
  EntryText,
  EntryTitle,
  HomeSection,
  HomeStack,
  SectionLink,
  Total,
  Totals,
} from "@/home/home-page.style";
import { siteTotals } from "@/home/queries";
import { BandGrid } from "@/live/band-grid";
import { everyConcert, liveSeriesList } from "@/live/queries";
import { SearchBox } from "@/search/search-box";
import { canonical } from "@/shared/canonical";
import { ListColumns, ListPageHeader } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { songStats } from "@/stats/queries";

export const metadata: Metadata = { alternates: canonical("/") };

export default async function HomePage() {
  const [t, tc, totals, concerts, bands, songs, episodes] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    siteTotals(),
    everyConcert(),
    liveSeriesList(),
    songStats({}),
    latestEpisodes(LATEST_EPISODE_COUNT),
  ]);
  const view = homePageView({ totals, concerts, bands, songs, episodes, t, tc });
  return (
    <HomeStack>
      <ListPageHeader title={t("site.name")} intro={t("site.description")} />
      <SearchBox label={t("home.searchLabel")} searching={t("search.searching")} wide />
      <EntryGrid>
        {view.entries.map((entry) => (
          <EntryLink key={entry.key} href={entry.href} entry={entry.key}>
            <EntryTitle>{entry.title}</EntryTitle>
            <EntryText>{entry.text}</EntryText>
          </EntryLink>
        ))}
      </EntryGrid>
      <Totals label={t("home.totalsLabel")}>
        {view.totals.map((total) => (
          <Total key={total.key} value={total.value} label={total.label} />
        ))}
      </Totals>
      {view.concerts.length > 0 && (
        <HomeSection>
          <SectionHeading
            action={<SectionLink href={view.liveHref}>{t("home.allConcerts")}</SectionLink>}
          >
            {t("home.latestConcerts")}
          </SectionHeading>
          <DrillList numbered={false} rows={view.concerts} />
        </HomeSection>
      )}
      {view.bands.length > 0 && (
        <HomeSection>
          <SectionHeading
            action={<SectionLink href={view.liveHref}>{t("home.allBands")}</SectionLink>}
          >
            {t("home.bands")}
          </SectionHeading>
          <BandGrid tiles={view.bands} />
        </HomeSection>
      )}
      <ListColumns>
        {view.songs.length > 0 && (
          <HomeSection>
            <SectionHeading
              action={<SectionLink href={view.statsHref}>{t("home.moreStats")}</SectionLink>}
            >
              {t("home.topSongs")}
            </SectionHeading>
            <DrillList rows={view.songs} />
          </HomeSection>
        )}
        {view.episodes.length > 0 && (
          <HomeSection>
            <SectionHeading
              action={<SectionLink href={view.showsHref}>{t("home.allShows")}</SectionLink>}
            >
              {t("home.latestEpisodes")}
            </SectionHeading>
            <DrillList numbered={false} rows={view.episodes} />
          </HomeSection>
        )}
      </ListColumns>
    </HomeStack>
  );
}
