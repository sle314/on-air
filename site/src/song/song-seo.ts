import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { CreditedArtist } from "@/db/sql";
import { airDate } from "@/i18n/format";
import { HIDDEN } from "@/live/live-seo";
import { absolute, pageMetadata } from "@/seo/metadata";
import type { PreviewFacts } from "@/seo/preview.helpers";
import { airingsOf } from "@/shared/count";
import { releaseYear } from "@/shared/dates";
import { artistPath, imageUrl, songPath } from "@/shared/urls";
import type { Song, SongEpisode } from "./queries";

export async function songMetadata(song: Song, episodes: SongEpisode[]): Promise<Metadata> {
  const t = await getTranslations("seo");
  const plays = airingsOf(episodes);
  const year = releaseYear(song)?.toString();
  const description = [
    episodes[0]
      ? t("song", {
          title: song.title,
          artist: song.artist,
          plays,
          episodes: episodes.length,
          last: airDate(episodes[0].airDate),
        })
      : t("songLive", { title: song.title, artist: song.artist }),
    ...(year ? [t("songReleased", { year })] : []),
  ].join(" ");
  const metadata = await pageMetadata({
    title: `${song.title} – ${song.artist}`,
    description,
    path: songPath(song.slug),
    image: song.coverUrl,
    drawn: true,
  });
  // Known only from concerts, whose data is for personal use: kept from search engines.
  return episodes.length > 0 ? metadata : { ...metadata, ...HIDDEN };
}

export async function songPreview(song: Song, episodes: SongEpisode[]): Promise<PreviewFacts> {
  const t = await getTranslations();
  const plays = airingsOf(episodes);
  const year = releaseYear(song)?.toString();
  return {
    kicker: t("preview.song"),
    title: song.title,
    line: song.artist,
    figures: [
      ...(episodes.length > 0
        ? [t("units.plays", { count: plays }), t("units.episodes", { count: episodes.length })]
        : []),
      ...(year ? [t("preview.released", { year })] : []),
    ],
    image: song.coverUrl,
  };
}

export function songJsonLd(song: Song, artists: CreditedArtist[], artistPages: readonly string[]) {
  const withPage = new Set(artistPages);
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
            url: withPage.has(artist.slug) ? absolute(artistPath(artist.slug)) : undefined,
          }))
        : { "@type": "MusicGroup", name: song.artist },
  };
}
