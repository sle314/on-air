import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { airDate } from "@/i18n/format";
import type { BandSong, Concert, LiveSeries } from "@/live/queries";
import { pageMetadata } from "@/seo/metadata";
import { artistPath, bandSongPath, concertPath } from "@/shared/urls";

// Concerts are kept locally only, never for search engines.
export const HIDDEN = { robots: { index: false, follow: false } } satisfies Metadata;

/** The page of a band seen only live. */
export async function liveMetadata(series: LiveSeries): Promise<Metadata> {
  const t = await getTranslations();
  const metadata = await pageMetadata({
    title: series.name,
    description: t("seo.concerts", { band: series.name, count: series.concerts }),
    path: artistPath(series.artistSlug),
    drawn: true,
  });
  return { ...metadata, ...HIDDEN };
}

export async function concertMetadata(concert: Concert): Promise<Metadata> {
  const t = await getTranslations();
  const place = concert.venue ?? concert.title;
  const metadata = await pageMetadata({
    title: t("concert.title", { band: concert.bandName, place }),
    description: t("seo.concert", { band: concert.bandName, place, date: airDate(concert.date) }),
    path: concertPath(concert.artistSlug, concert.id, concert.date, concert.city),
  });
  return { ...metadata, ...HIDDEN };
}

export async function bandSongMetadata(series: LiveSeries, song: BandSong): Promise<Metadata> {
  const t = await getTranslations();
  const metadata = await pageMetadata({
    title: t("bandSong.title", { song: song.title, band: series.name }),
    description: t("bandSong.description", {
      song: song.title,
      band: series.name,
      plays: song.plays,
    }),
    path: bandSongPath(series.artistSlug, song.slug),
  });
  return { ...metadata, ...HIDDEN };
}
