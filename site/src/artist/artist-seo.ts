import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { airDate, allOfList } from "@/i18n/format";
import { absolute, pageMetadata } from "@/seo/metadata";
import { artistPath, imageUrl, songPath } from "@/shared/urls";
import type { Artist, ArtistSong } from "./queries";

/** How many of the artist's songs its description and structured data name. */
const NAMED_SONGS = 3;

export async function artistMetadata(artist: Artist, songs: ArtistSong[]): Promise<Metadata> {
  const t = await getTranslations("seo");
  const top = songs.slice(0, NAMED_SONGS).map((song) => song.title);
  const description = [
    t("artist", {
      name: artist.name,
      plays: artist.plays,
      songs: artist.songs,
      episodes: artist.episodes,
      last: airDate(artist.lastAired),
    }),
    ...(top.length > 0 ? [t("artistTop", { songs: allOfList(top) })] : []),
  ].join(" ");
  return pageMetadata({
    title: artist.name,
    description,
    path: artistPath(artist.slug),
    image: artist.photo?.url ?? artist.songCover,
  });
}

export function artistJsonLd(artist: Artist, songs: ArtistSong[]) {
  return {
    "@context": "https://schema.org",
    "@type": "MusicGroup",
    name: artist.name,
    url: absolute(artistPath(artist.slug)),
    image: imageUrl(artist.photo?.url ?? artist.songCover) ?? undefined,
    track: songs.slice(0, NAMED_SONGS).map((song) => ({
      "@type": "MusicRecording",
      name: song.title,
      url: absolute(songPath(song.slug)),
    })),
  };
}
