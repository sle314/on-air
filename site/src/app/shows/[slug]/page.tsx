import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Artwork } from "@/components/artwork";
import { EpisodeGrid } from "@/components/episode-grid";
import { RankedList } from "@/components/ranked-list";
import { SectionHeading } from "@/components/section-heading";
import { latestEpisodes } from "@/db/queries/episodes";
import { getShow, showParams } from "@/db/queries/shows";
import { topArtists, topRecordings } from "@/db/queries/stats";
import { getMessages } from "@/i18n";
import { airDate } from "@/i18n/format";
import { artistPath, decoded, showEpisodesPath, songPath } from "@/lib/urls";

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = showParams;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const show = await getShow(decoded((await params).slug));
  return { title: show?.name ?? getMessages().notFound.title };
}

export default async function ShowPage({ params }: Props) {
  const show = await getShow(decoded((await params).slug));
  if (!show) notFound();
  const messages = getMessages();
  const [songs, artists, episodes] = await Promise.all([
    topRecordings(show.id),
    topArtists(show.id),
    latestEpisodes(show.id),
  ]);
  return (
    <div className="space-y-10">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <Artwork src={show.imageUrl} alt="" sizes="160px" className="w-40 shrink-0" />
        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{show.name}</h1>
          {show.description && (
            <p className="max-w-prose text-muted-foreground">{show.description}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {messages.show.progress(show.analysed, show.listed)}
            {show.incomplete > 0 && ` · ${messages.show.incomplete(show.incomplete)}`}
          </p>
        </div>
      </header>

      {songs.length === 0 ? (
        <p className="text-muted-foreground">
          {show.analysed === 0 ? messages.show.notAnalysed : messages.show.noSongs}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          <section>
            <SectionHeading>{messages.show.topSongs}</SectionHeading>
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
          <section>
            <SectionHeading>{messages.show.topArtists}</SectionHeading>
            <RankedList
              items={artists.map((artist) => ({
                key: artist.id,
                href: artistPath(artist.id, artist.nameKey),
                title: artist.name,
                detail: messages.units.songs(artist.songs),
                count: messages.units.plays(artist.airings),
              }))}
            />
          </section>
        </div>
      )}

      <section>
        <SectionHeading
          action={
            <Link href={showEpisodesPath(show.slug)} className="text-sm hover:underline">
              {messages.show.allEpisodes}
            </Link>
          }
        >
          {messages.show.latestEpisodes}
        </SectionHeading>
        <EpisodeGrid episodes={episodes} />
      </section>
    </div>
  );
}
