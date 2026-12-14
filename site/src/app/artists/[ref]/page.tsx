import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RankedList } from "@/components/ranked-list";
import { SectionHeading } from "@/components/section-heading";
import { artistSongs, getArtist } from "@/db/queries/artists";
import { artistParams } from "@/db/queries/routes";
import { getMessages } from "@/i18n";
import { airDate } from "@/i18n/format";
import { canonical } from "@/lib/canonical";
import { fromRef } from "@/lib/ref";
import { artistPath, songPath } from "@/lib/urls";

interface Props {
  params: Promise<{ ref: string }>;
}

export const generateStaticParams = artistParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const artist = await fromRef(params, getArtist);
  if (!artist) return { title: getMessages().notFound.title };
  return { title: artist.name, alternates: canonical(artistPath(artist.id, artist.nameKey)) };
}

export default async function ArtistPage({ params }: Props) {
  const artist = await fromRef(params, getArtist);
  if (!artist) notFound();
  const messages = getMessages();
  const songs = await artistSongs(artist.id);
  return (
    <div className="space-y-10">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">{artist.name}</h1>
        <p className="text-sm text-muted-foreground">
          {messages.units.plays(artist.airings)} · {messages.units.songs(artist.songs)} ·{" "}
          {messages.units.episodes(artist.episodes)} ·{" "}
          {messages.artist.span(airDate(artist.firstAired), airDate(artist.lastAired))}
        </p>
      </header>
      <section>
        <SectionHeading>{messages.artist.songs}</SectionHeading>
        <RankedList
          items={songs.map((song) => ({
            key: song.trackId,
            href: songPath(song.trackId, song.songKey),
            title: song.title,
            detail: `${song.artist} · ${messages.show.lastAired(airDate(song.lastAired))}`,
            count: messages.units.plays(song.airings),
          }))}
        />
      </section>
    </div>
  );
}
