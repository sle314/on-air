import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { artistHubOf } from "@/artist/artist-hub";
import { artistPageView } from "@/artist/artist-page.helpers";
import { ConcertTable } from "@/live/concert-table";
import { HIDDEN } from "@/live/live-seo";
import { bandCities, bandTours, concertList } from "@/live/queries";
import { liveParams } from "@/routes/params";
import { pageMetadata } from "@/seo/metadata";
import { artistConcertsPath, type SearchParams } from "@/shared/urls";

interface Props {
  params: Promise<{ ref: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = liveParams;

/** Only a band with concerts has this tab. */
async function bandHubOf(params: Props["params"]) {
  const hub = await artistHubOf(params);
  return hub?.live ? { ...hub, live: hub.live } : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const hub = await bandHubOf(params);
  if (!hub) return { title: t("notFound.title") };
  const title = t("artist.concertsTitle", { name: hub.name });
  const metadata = await pageMetadata({
    title,
    description: title,
    path: artistConcertsPath(hub.slug),
  });
  return { ...metadata, ...HIDDEN };
}

/** Every concert of a band, newest or oldest first, each opening in place to its setlist. */
export default async function ArtistConcertsPage({ params, searchParams }: Props) {
  const hub = await bandHubOf(params);
  if (!hub) notFound();
  const [t, tc, tours, cities] = await Promise.all([
    getTranslations(),
    getTranslations("countries"),
    bandTours(hub.live.id),
    bandCities(hub.live.id),
  ]);
  const concerts = artistPageView({ hub, songs: [], tours, cities, t, tc }).concerts;
  if (!concerts) notFound();
  return (
    <ConcertTable
      searchParams={searchParams}
      rows={(carried) => concertList(concerts.id, concerts.tourOf(carried))}
      view={concerts}
    />
  );
}
