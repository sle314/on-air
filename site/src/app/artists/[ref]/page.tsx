import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { artistPageView } from "@/artist/artist-page.helpers";
import { ArtistCountries } from "@/artist/artist-page.style";
import { ArtistPhoto } from "@/artist/artist-photo";
import { artistJsonLd, artistMetadata } from "@/artist/artist-seo";
import { artistBySlug, artistSongs, getArtist } from "@/artist/queries";
import { Artwork } from "@/artwork/artwork";
import { DrillList } from "@/drill/drill-list";
import { liveSeriesOf } from "@/live/queries";
import { artistParams } from "@/routes/params";
import { JsonLd } from "@/seo/json-ld";
import { DetailFacts, DetailHeader, DetailHighlightsLink, DetailPage } from "@/shared/detail-page";
import { OutLink } from "@/shared/out-link";
import { fromSlug } from "@/shared/ref";
import { SectionHeading } from "@/shared/section-heading";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = artistParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const artist = await fromSlug(params, artistBySlug, getArtist);
  if (!artist) return { title: t("notFound.title") };
  return artistMetadata(artist, await artistSongs(artist.id));
}

export default async function ArtistPage({ params }: Props) {
  const artist = await fromSlug(params, artistBySlug, getArtist);
  if (!artist) notFound();
  const [t, tc] = await Promise.all([getTranslations(), getTranslations("countries")]);
  const [songs, live] = await Promise.all([artistSongs(artist.id), liveSeriesOf(artist.slug)]);
  const view = artistPageView({ artist, songs, live, t, tc });
  const photo = artist.photo;
  return (
    <DetailPage>
      <JsonLd data={artistJsonLd(artist, songs)} />
      <DetailHeader
        picture={
          <>
            {!photo && artist.songCover && (
              <Artwork
                src={artist.songCover}
                alt={artist.name}
                sizes="160px"
                placement="pageHeader"
              />
            )}
            {photo && view.credit && (
              <ArtistPhoto
                photo={photo}
                name={artist.name}
                credit={t.rich(view.credit.key, {
                  author: view.credit.author,
                  host: view.credit.host,
                  link: (chunks) => <OutLink href={photo.pageUrl}>{chunks}</OutLink>,
                })}
              />
            )}
          </>
        }
        title={artist.name}
      >
        {view.countries && <ArtistCountries>{view.countries}</ArtistCountries>}
        <DetailFacts>
          {t("units.plays", { count: artist.plays })}
          {" ·"} {t("units.songs", { count: artist.songs })}
          {" ·"} {t("units.episodes", { count: artist.episodes })}
          {" ·"}{" "}
          {view.airedOnce
            ? t("artist.playedOn", { date: view.firstAired })
            : t("artist.playedFrom", { first: view.firstAired, last: view.lastAired })}
        </DetailFacts>
        {view.highlightsHref && (
          <DetailHighlightsLink href={view.highlightsHref}>
            {t("stats.seeHighlights")}
          </DetailHighlightsLink>
        )}
        {view.liveHref && (
          <DetailHighlightsLink href={view.liveHref}>{t("live.seeConcerts")}</DetailHighlightsLink>
        )}
      </DetailHeader>
      <section>
        <SectionHeading>{t("artist.songs")}</SectionHeading>
        <DrillList above={["artist"]} rows={view.songRows} />
      </section>
    </DetailPage>
  );
}
