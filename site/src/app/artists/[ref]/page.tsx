import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArtistPhoto, photoCredit } from "@/artist/artist-photo";
import { artistJsonLd, artistMetadata } from "@/artist/artist-seo";
import { artistBySlug, artistSongs, getArtist } from "@/artist/queries";
import { Artwork } from "@/artwork/artwork";
import { localCountryName } from "@/countries/country-filter";
import { DrillList } from "@/drill/drill-list";
import { airDate } from "@/i18n/format";
import { songRow } from "@/list/rows";
import { artistParams } from "@/routes/params";
import { JsonLd } from "@/seo/json-ld";
import { OutLink } from "@/shared/out-link";
import { fromSlug } from "@/shared/ref";
import { SectionHeading } from "@/shared/section-heading";
import { statsHref } from "@/stats/stats-query";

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
  const songs = await artistSongs(artist.id);
  const photo = artist.photo;
  const credit = photo && photoCredit(photo);
  return (
    <div className="space-y-10">
      <JsonLd data={artistJsonLd(artist, songs)} />
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end">
        {!photo && artist.songCover && (
          <Artwork
            src={artist.songCover}
            alt={artist.name}
            sizes="160px"
            className="w-40 shrink-0"
            header
          />
        )}
        {photo && credit && (
          <ArtistPhoto
            photo={photo}
            name={artist.name}
            credit={t.rich(credit.key, {
              author: photo.author ?? "",
              host: credit.host,
              link: (chunks) => <OutLink href={photo.pageUrl}>{chunks}</OutLink>,
            })}
          />
        )}
        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{artist.name}</h1>
          {artist.countries.length > 0 && (
            <p className="text-lg">
              {artist.countries.map((code) => localCountryName(code, tc)).join(" · ")}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {t("units.plays", { count: artist.plays })} ·{" "}
            {t("units.songs", { count: artist.songs })} ·{" "}
            {t("units.episodes", { count: artist.episodes })} ·{" "}
            {artist.firstAired === artist.lastAired
              ? t("artist.playedOn", { date: airDate(artist.firstAired) })
              : t("artist.playedFrom", {
                  first: airDate(artist.firstAired),
                  last: airDate(artist.lastAired),
                })}
          </p>
          {artist.mainShow && (
            <Link
              href={statsHref({ show: artist.mainShow, artist: artist.name }, "highlights")}
              className="inline-block text-sm text-muted-foreground underline hover:text-foreground"
            >
              {t("stats.seeHighlights")}
            </Link>
          )}
        </div>
      </header>
      <section>
        <SectionHeading>{t("artist.songs")}</SectionHeading>
        <DrillList above={["artist"]} rows={songs.map((song) => songRow(song, t))} />
      </section>
    </div>
  );
}
