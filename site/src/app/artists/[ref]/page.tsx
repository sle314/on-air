import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArtistPhoto, OutLink } from "@/components/artist-photo";
import { Artwork } from "@/components/artwork";
import { DrillList } from "@/components/drill-list";
import { SectionHeading } from "@/components/section-heading";
import { artistBySlug, artistSongs, getArtist } from "@/db/queries/artists";
import { artistParams } from "@/db/queries/routes";
import { airDate, countryName } from "@/i18n/format";
import { canonical } from "@/lib/canonical";
import { fromSlug } from "@/lib/ref";
import { songRow } from "@/lib/rows";
import { artistPath, hostName } from "@/lib/urls";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = artistParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const artist = await fromSlug(params, artistBySlug, getArtist);
  if (!artist) return { title: t("notFound.title") };
  return { title: artist.name, alternates: canonical(artistPath(artist.slug)) };
}

export default async function ArtistPage({ params }: Props) {
  const artist = await fromSlug(params, artistBySlug, getArtist);
  if (!artist) notFound();
  const t = await getTranslations();
  const songs = await artistSongs(artist.id);
  const photo = artist.photo;
  return (
    <div className="space-y-10">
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
        {photo && (
          <ArtistPhoto
            photo={photo}
            name={artist.name}
            credit={t.rich(photo.author ? "artist.photoBy" : "artist.photoFrom", {
              author: photo.author ?? "",
              host: hostName(photo.pageUrl),
              link: (chunks) => <OutLink href={photo.pageUrl}>{chunks}</OutLink>,
            })}
          />
        )}
        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{artist.name}</h1>
          {artist.countries.length > 0 && (
            <p className="text-lg">
              {artist.countries
                .map((code) => countryName(code, (former) => t(`countries.former.${former}`)))
                .join(" · ")}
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
        </div>
      </header>
      <section>
        <SectionHeading>{t("artist.songs")}</SectionHeading>
        <DrillList above={["artist"]} rows={songs.map((song) => songRow(song, t))} />
      </section>
    </div>
  );
}
