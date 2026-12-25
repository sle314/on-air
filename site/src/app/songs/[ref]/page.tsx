import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Fragment } from "react";
import { artistsWithPage } from "@/artist/queries";
import { Artwork } from "@/artwork/artwork";
import { DrillList } from "@/drill/drill-list";
import { FavoriteStar } from "@/favorites/favorite-star";
import { livePerformancesOf } from "@/live/queries";
import { songParams } from "@/routes/params";
import { JsonLd } from "@/seo/json-ld";
import { DetailFacts, DetailHeader, DetailHighlightsLink, DetailPage } from "@/shared/detail-page";
import { fromSlug } from "@/shared/ref";
import { SectionHeading } from "@/shared/section-heading";
import { getSong, songArtists, songBySlug, songEpisodes, songVersions } from "@/song/queries";
import { songPageView } from "@/song/song-page.helpers";
import { SongArtistLink, SongArtists } from "@/song/song-page.style";
import { songJsonLd, songMetadata } from "@/song/song-seo";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = songParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const song = await fromSlug(params, songBySlug, getSong);
  if (!song) return { title: t("notFound.title") };
  return songMetadata(song, await songEpisodes(song.recording));
}

export default async function SongPage({ params }: Props) {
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
    live,
    artistPages,
    t,
    tc,
  });
  return (
    <DetailPage>
      <JsonLd data={songJsonLd(song, artists, artistPages)} />
      <DetailHeader
        picture={<Artwork src={song.coverUrl} alt="" sizes="160px" placement="pageHeader" />}
        title={song.title}
        action={<FavoriteStar favorite={view.favorite} name={view.favoriteName} />}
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
            {t("stats.seeHighlights")}
          </DetailHighlightsLink>
        )}
      </DetailHeader>

      {view.airings && (
        <section>
          <SectionHeading>{t("song.airings")}</SectionHeading>
          <DrillList above={["song"]} numbered={false} rows={view.airings} />
        </section>
      )}

      {view.playedLive && (
        <section>
          <SectionHeading>{t("live.playedLive")}</SectionHeading>
          <DrillList numbered={false} rows={view.playedLive} />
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
