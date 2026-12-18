import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { OverviewCountryFilter, OverviewList, OverviewListLoading } from "@/drill/overview-list";
import { showEpisodeList } from "@/episode/queries";
import { showParams } from "@/routes/params";
import { pageMetadata } from "@/seo/metadata";
import { DetailPage } from "@/shared/detail-page";
import { ListColumns, ListNote } from "@/shared/list-page";
import { SectionHeading } from "@/shared/section-heading";
import { type SearchParams, showPath } from "@/shared/urls";
import { showFromParams } from "@/show/from-params";
import { showPageView } from "@/show/show-page.helpers";
import { SectionAllLink, ShowPlayedLists } from "@/show/show-page.style";
import { ARTIST_TABLE, EPISODE_TABLE, SONG_TABLE } from "@/show/table-specs";
import { artistStats, songStats } from "@/stats/queries";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await showFromParams(params);
  if (!show) return { title: t("notFound.title") };
  return pageMetadata({
    title: show.name,
    description: show.description ?? t("seo.show", { name: show.name, count: show.analysed }),
    path: showPath(show.slug),
    image: show.imageUrl,
  });
}

export default async function ShowPage({ params, searchParams }: Props) {
  const show = await showFromParams(params);
  if (!show) notFound();
  const t = await getTranslations();
  const [songs, artists, episodes] = await Promise.all([
    songStats({ show: show.id }),
    artistStats({ show: show.id }),
    showEpisodeList(show.id),
  ]);
  const view = showPageView({ show, songs, artists, episodes, t });
  return (
    <DetailPage>
      {view.songsEmptyNote ? (
        <ListNote>{view.songsEmptyNote}</ListNote>
      ) : (
        <ShowPlayedLists>
          <Suspense>
            <OverviewCountryFilter
              searchParams={searchParams}
              base={view.base}
              offered={view.offered}
            />
          </Suspense>
          <ListColumns>
            <section>
              <SectionHeading
                action={
                  <SectionAllLink href={view.allSongsHref}>{t("show.allSongs")}</SectionAllLink>
                }
              >
                {t("show.topSongs")}
              </SectionHeading>
              <Suspense fallback={<OverviewListLoading />}>
                <OverviewList
                  searchParams={searchParams}
                  param="songs"
                  base={view.base}
                  rows={songs}
                  spec={SONG_TABLE}
                  toRow={view.songRow}
                  label={view.songsPagesLabel}
                />
              </Suspense>
            </section>
            <section>
              <SectionHeading
                action={
                  <SectionAllLink href={view.allArtistsHref}>{t("show.allArtists")}</SectionAllLink>
                }
              >
                {t("show.topArtists")}
              </SectionHeading>
              <Suspense fallback={<OverviewListLoading />}>
                <OverviewList
                  searchParams={searchParams}
                  param="artists"
                  base={view.base}
                  rows={artists}
                  spec={ARTIST_TABLE}
                  toRow={view.artistRow}
                  label={view.artistsPagesLabel}
                />
              </Suspense>
            </section>
          </ListColumns>
        </ShowPlayedLists>
      )}

      <section>
        <SectionHeading
          action={
            <SectionAllLink href={view.allEpisodesHref}>{t("show.allEpisodes")}</SectionAllLink>
          }
        >
          {t("show.latestEpisodes")}
        </SectionHeading>
        {view.noEpisodes ? (
          <ListNote>{t("episodes.empty")}</ListNote>
        ) : (
          <Suspense fallback={<OverviewListLoading />}>
            <OverviewList
              searchParams={searchParams}
              param="episodes"
              base={view.base}
              rows={episodes}
              spec={EPISODE_TABLE}
              numbered={false}
              toRow={view.episodeRow}
              label={view.episodesPagesLabel}
            />
          </Suspense>
        )}
      </section>
    </DetailPage>
  );
}
