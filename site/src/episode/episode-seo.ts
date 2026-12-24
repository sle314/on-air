import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { SongSummary } from "@/db/sql";
import { airDate, allOfList } from "@/i18n/format";
import { pageMetadata } from "@/seo/metadata";
import type { PreviewFacts } from "@/seo/preview.helpers";
import { episodePath } from "@/shared/urls";
import type { Episode } from "./queries";

/** How many of the episode's songs its description names. */
const NAMED_SONGS = 3;

export async function episodeMetadata(episode: Episode, songs: SongSummary[]): Promise<Metadata> {
  const t = await getTranslations("seo");
  const date = airDate(episode.airDate);
  const named = songs.slice(0, NAMED_SONGS).map((song) => `${song.title} (${song.artist})`);
  const description = episode.analysed
    ? [
        t("episode", { count: songs.length, title: episode.title, date }),
        ...(named.length > 0 ? [t("episodeTop", { songs: allOfList(named) })] : []),
      ].join(" ")
    : t("episodeWaiting", { title: episode.title, date });
  return pageMetadata({
    title: episode.title,
    description,
    path: episodePath(episode.id, episode.airDate),
    drawn: true,
  });
}

export async function episodePreview(
  episode: Episode,
  songs: SongSummary[],
): Promise<PreviewFacts> {
  const t = await getTranslations();
  return {
    kicker: episode.showName ?? t("preview.episode"),
    title: episode.title,
    line: airDate(episode.airDate),
    figures: episode.analysed ? [t("units.songs", { count: songs.length })] : [],
    image: episode.imageUrl,
  };
}
