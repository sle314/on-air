import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { RankedList } from "@/components/ranked-list";
import { SectionHeading } from "@/components/section-heading";
import { artistSongs, getArtist } from "@/db/queries/artists";
import { artistParams } from "@/db/queries/routes";
import { airDate } from "@/i18n/format";
import { canonical } from "@/lib/canonical";
import { fromRef } from "@/lib/ref";
import { artistPath, songPath } from "@/lib/urls";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = artistParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const artist = await fromRef(params, getArtist);
  if (!artist) return { title: t("notFound.title") };
  return { title: artist.name, alternates: canonical(artistPath(artist.id, artist.nameKey)) };
}

export default async function ArtistPage({ params }: Props) {
  const artist = await fromRef(params, getArtist);
  if (!artist) notFound();
  const t = await getTranslations();
  const songs = await artistSongs(artist.id);
  return (
    <div className="space-y-10">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">{artist.name}</h1>
        <p className="text-sm text-muted-foreground">
          {t("units.plays", { count: artist.airings })} ·{" "}
          {t("units.songs", { count: artist.songs })} ·{" "}
          {t("units.episodes", { count: artist.episodes })} ·{" "}
          {artist.firstAired === artist.lastAired
            ? t("artist.playedOn", { date: airDate(artist.firstAired) })
            : t("artist.playedFrom", {
                first: airDate(artist.firstAired),
                last: airDate(artist.lastAired),
              })}
        </p>
      </header>
      <section>
        <SectionHeading>{t("artist.songs")}</SectionHeading>
        <RankedList
          items={songs.map((song) => ({
            key: song.trackId,
            href: songPath(song.trackId, song.songKey),
            title: song.title,
            detail: `${song.artist} · ${t("show.lastAired", { date: airDate(song.lastAired) })}`,
            count: t("units.plays", { count: song.airings }),
          }))}
        />
      </section>
    </div>
  );
}
