import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Fragment, Suspense } from "react";
import { artistsWithPage } from "@/artist/queries";
import { DrillList } from "@/drill/drill-list";
import { FavoriteStar } from "@/favorites/favorite-star";
import { livePerformancesOf } from "@/live/queries";
import { songParams } from "@/routes/params";
import { JsonLd } from "@/seo/json-ld";
import { DetailFacts, DetailHeader, DetailHighlightsLink, DetailPage } from "@/shared/detail-page";
import { fromSlug } from "@/shared/ref";
import { SectionHeading } from "@/shared/section-heading";
import type { SearchParams } from "@/shared/urls";
import { ShowTableLoading } from "@/show/show-table";
import { getSong, songArtists, songBySlug, songEpisodes, songVersions } from "@/song/queries";
import { SongLive } from "@/song/song-live";
import { songPageView } from "@/song/song-page.helpers";
import { SongArtistLink, SongArtists } from "@/song/song-page.style";
import { SongPicture } from "@/song/song-picture";
import { songJsonLd, songMetadata } from "@/song/song-seo";

interface Props {
  params: Promise<{ ref: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = songParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const song = await fromSlug(params, songBySlug, getSong);
  if (!song) return { title: t("notFound.title") };
  return songMetadata(song, await songEpisodes(song.recording));
}

export default async function SongPage({ params, searchParams }: Props) {
  const song = await fromSlug(params, songBySlug, getSong);
  if (!song) notFound();
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const [artists, episodes, versions, live, artistPages] = await Promise.all([
    songArtists(song.recording),
    songEpisodes(song.recording),
    songVersions(song.recording),
    livePerformancesOf(song.recording),
    artistsWithPage(),
  ]);
  const view = songPageView({
    song,
    artists,
    episodes,
    versions,
    artistPages,
    t,
    tc,
  });
  return (
    <DetailPage>
      <JsonLd data={songJsonLd(song, artists, artistPages)} />
      <DetailHeader
        picture={<SongPicture cover={song.coverUrl} photo={song.photo} />}
        title={song.title}
        action={<FavoriteStar favorite={view.favorite} />}
      >
        <SongArtists>
          {view.artists
            ? view.artists.map((artist) => (
                <Fragment key={artist.key}>
                  {artist.separated && ", "}
                  {artist.href ? (
                    <SongArtistLink href={artist.href}>{artist.name}</SongArtistLink>
                  ) : (
                    artist.name
                  )}
                </Fragment>
              ))
            : song.artist}
        </SongArtists>
        <DetailFacts>
          {view.album}
          {view.radio}
          {view.allVersions}
        </DetailFacts>
        {view.origin && <DetailFacts>{view.origin}</DetailFacts>}
        {view.highlightsHref && (
          <DetailHighlightsLink href={view.highlightsHref}>
            {t("stats.seeRadioHighlights")}
          </DetailHighlightsLink>
        )}
      </DetailHeader>

      {live.length > 0 && (
        <Suspense fallback={<ShowTableLoading />}>
          <SongLive performances={live} searchParams={searchParams} />
        </Suspense>
      )}

      {view.airings && (
        <section>
          <SectionHeading>{t("song.airings")}</SectionHeading>
          <DrillList above={["song"]} numbered={false} rows={view.airings} />
        </section>
      )}

      {view.versions && (
        <section>
          <SectionHeading>{t("song.otherVersions")}</SectionHeading>
          <DrillList above={["song"]} rows={view.versions} />
        </section>
      )}
    </DetailPage>
  );
}
