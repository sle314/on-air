import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { airDate } from "@/i18n/format";
import type { Concert, LiveSeries } from "@/live/queries";
import { pageMetadata } from "@/seo/metadata";
import { concertPath, livePath } from "@/shared/urls";

// Concerts are kept locally only, never for search engines.
const HIDDEN = { robots: { index: false, follow: false } } satisfies Metadata;

export async function liveMetadata(series: LiveSeries): Promise<Metadata> {
  const t = await getTranslations();
  const metadata = await pageMetadata({
    title: t("live.title", { band: series.name }),
    description: t("seo.concerts", { band: series.name, count: series.concerts }),
    path: livePath(series.artistSlug),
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
