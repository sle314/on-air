import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { airDate, allOfList } from "@/i18n/format";
import type { LiveSeries } from "@/live/queries";
import { absolute, pageMetadata } from "@/seo/metadata";
import type { PreviewFacts } from "@/seo/preview.helpers";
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
    drawn: true,
  });
}

/** An artist's preview: what the radio played, and how many concerts when a band's are kept. */
export async function artistPreview(
  radio: Artist | undefined,
  live: LiveSeries | undefined,
): Promise<PreviewFacts | undefined> {
  const t = await getTranslations();
  const name = radio?.name ?? live?.name;
  if (name === undefined) return undefined;
  return {
    kicker: t(radio ? "preview.artist" : "preview.band"),
    title: name,
    figures: [
      ...(radio
        ? [
            t("units.plays", { count: radio.plays }),
            t("units.songs", { count: radio.songs }),
            t("units.episodes", { count: radio.episodes }),
          ]
        : []),
      ...(live ? [t("units.concerts", { count: live.concerts })] : []),
    ],
    image: radio?.photo?.url ?? live?.imageUrl ?? radio?.songCover,
  };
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
