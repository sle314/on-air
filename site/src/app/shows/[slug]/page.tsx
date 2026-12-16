import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import {
  OverviewCountryFilter,
  OverviewList,
  OverviewListLoading,
} from "@/components/overview-list";
import { SectionHeading } from "@/components/section-heading";
import { showEpisodeList } from "@/db/queries/episodes";
import { getShow, showParams } from "@/db/queries/shows";
import { artistStats, songStats } from "@/db/queries/stats";
import { artistRow, episodeRow, songRow } from "@/lib/rows";
import {
  ARTIST_TABLE,
  countriesIn,
  EPISODE_TABLE,
  type SearchParams,
  SONG_TABLE,
} from "@/lib/table";
import { decoded, type ShowSection, showPath, showSectionPath } from "@/lib/urls";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const show = await getShow(decoded((await params).slug));
  return { title: show?.name ?? t("notFound.title") };
}

export default async function ShowPage({ params, searchParams }: Props) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const t = await getTranslations();
  const [songs, artists, episodes] = await Promise.all([
    songStats({ show: show.id }),
    artistStats({ show: show.id }),
    showEpisodeList(show.id),
  ]);
  const base = showPath(show.slug);
  const pagesOf = (list: string) => t("table.pagesOf", { list });
  const allLink = (section: ShowSection, text: string) => (
    <Link href={showSectionPath(show.slug, section)} className="text-sm hover:underline">
      {text}
    </Link>
  );
  return (
    <div className="space-y-10">
      {songs.length === 0 ? (
        <p className="text-muted-foreground">
          {show.analysed === 0 ? t("show.notAnalysed") : t("show.noSongs")}
        </p>
      ) : (
        <div className="space-y-6">
          <Suspense>
            <OverviewCountryFilter
              searchParams={searchParams}
              base={base}
              offered={[...countriesIn(songs, SONG_TABLE), ...countriesIn(artists, ARTIST_TABLE)]}
            />
          </Suspense>
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
            <section>
              <SectionHeading action={allLink("songs", t("show.allSongs"))}>
                {t("show.topSongs")}
              </SectionHeading>
              <Suspense fallback={<OverviewListLoading />}>
                <OverviewList
                  searchParams={searchParams}
                  param="songs"
                  base={base}
                  rows={songs}
                  spec={SONG_TABLE}
                  toRow={(song) => songRow(song, t, { show: show.id })}
                  label={pagesOf(t("show.topSongs"))}
                />
              </Suspense>
            </section>
            <section>
              <SectionHeading action={allLink("artists", t("show.allArtists"))}>
                {t("show.topArtists")}
              </SectionHeading>
              <Suspense fallback={<OverviewListLoading />}>
                <OverviewList
                  searchParams={searchParams}
                  param="artists"
                  base={base}
                  rows={artists}
                  spec={ARTIST_TABLE}
                  toRow={(artist) => artistRow(artist, t, { show: show.id })}
                  label={pagesOf(t("show.topArtists"))}
                />
              </Suspense>
            </section>
          </div>
        </div>
      )}

      <section>
        <SectionHeading action={allLink("episodes", t("show.allEpisodes"))}>
          {t("show.latestEpisodes")}
        </SectionHeading>
        {episodes.length === 0 ? (
          <p className="text-muted-foreground">{t("episodes.empty")}</p>
        ) : (
          <Suspense fallback={<OverviewListLoading />}>
            <OverviewList
              searchParams={searchParams}
              param="episodes"
              base={base}
              rows={episodes}
              spec={EPISODE_TABLE}
              numbered={false}
              toRow={(episode) => episodeRow(episode, t, { show: show.id, showName: show.name })}
              label={pagesOf(t("show.latestEpisodes"))}
            />
          </Suspense>
        )}
      </section>
    </div>
  );
}
