import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { CreditedArtist } from "@/db/sql";
import { airDate } from "@/i18n/format";
import { absolute, pageMetadata } from "@/seo/metadata";
import type { PreviewFacts } from "@/seo/preview.helpers";
import { artistPath, imageUrl, songPath } from "@/shared/urls";
import type { Song, SongEpisode } from "./queries";

export async function songMetadata(song: Song, episodes: SongEpisode[]): Promise<Metadata> {
  const t = await getTranslations("seo");
  const plays = episodes.reduce((sum, episode) => sum + episode.plays, 0);
  const year = song.firstReleased?.slice(0, 4);
  const description = [
    t("song", {
      title: song.title,
      artist: song.artist,
      plays,
      episodes: episodes.length,
      last: episodes[0] ? airDate(episodes[0].airDate) : "",
    }),
    ...(year ? [t("songReleased", { year })] : []),
  ].join(" ");
  return pageMetadata({
    title: `${song.title} – ${song.artist}`,
    description,
    path: songPath(song.slug),
    image: song.coverUrl,
    drawn: true,
  });
}

export async function songPreview(song: Song, episodes: SongEpisode[]): Promise<PreviewFacts> {
  const t = await getTranslations();
  const plays = episodes.reduce((sum, episode) => sum + episode.plays, 0);
  const year = song.firstReleased?.slice(0, 4);
  return {
    kicker: t("preview.song"),
    title: song.title,
    line: song.artist,
    figures: [
      t("units.plays", { count: plays }),
      t("units.episodes", { count: episodes.length }),
      ...(year ? [t("preview.released", { year })] : []),
    ],
    image: song.coverUrl,
  };
}

export function songJsonLd(song: Song, artists: CreditedArtist[]) {
  return {
    "@context": "https://schema.org",
    "@type": "MusicRecording",
    name: song.title,
    url: absolute(songPath(song.slug)),
    image: imageUrl(song.coverUrl) ?? undefined,
    datePublished: song.firstReleased ?? undefined,
    inAlbum: song.album ? { "@type": "MusicAlbum", name: song.album } : undefined,
    byArtist:
      artists.length > 0
        ? artists.map((artist) => ({
            "@type": "MusicGroup",
            name: artist.name,
            url: absolute(artistPath(artist.slug)),
          }))
        : { "@type": "MusicGroup", name: song.artist },
  };
}
