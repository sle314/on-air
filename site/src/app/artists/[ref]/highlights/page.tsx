import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ArtistHeader } from "@/artist/artist-header";
import { artistHubOf } from "@/artist/artist-hub";
import { AddressPicker } from "@/live/address-picker";
import { BandHighlights, BandHighlightsLoading } from "@/live/band-highlights-section";
import { HIDDEN } from "@/live/live-seo";
import { bandTours } from "@/live/queries";
import { tourFilterView } from "@/live/tours.helpers";
import { liveParams } from "@/routes/params";
import { pageMetadata } from "@/seo/metadata";
import { DetailPage } from "@/shared/detail-page";
import { artistHighlightsPath, type SearchParams } from "@/shared/urls";

interface Props {
  params: Promise<{ ref: string }>;
  searchParams: Promise<SearchParams>;
}

export const generateStaticParams = liveParams;

async function bandHubOf(params: Props["params"]) {
  const hub = await artistHubOf(params);
  return hub?.live ? { ...hub, live: hub.live } : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations();
  const hub = await bandHubOf(params);
  if (!hub) return { title: t("notFound.title") };
  const title = t("artist.highlightsTitle", { name: hub.name });
  const metadata = await pageMetadata({
    title,
    description: title,
    path: artistHighlightsPath(hub.slug),
  });
  return { ...metadata, ...HIDDEN };
}

/** A band's live highlights: how its concerts open, close and change over the years. */
export default async function ArtistHighlightsPage({ params, searchParams }: Props) {
  const hub = await bandHubOf(params);
  if (!hub) notFound();
  const [t, tours] = await Promise.all([getTranslations(), bandTours(hub.live.id)]);
  const filter = tourFilterView(tours, t);
  return (
    <DetailPage>
      <ArtistHeader hub={hub} tab="highlights" />
      {filter.picker && (
        <Suspense fallback={null}>
          <AddressPicker
            param={filter.picker.param}
            label={filter.picker.label}
            allText={filter.picker.allText}
            options={filter.picker.options}
          />
        </Suspense>
      )}
      <Suspense fallback={<BandHighlightsLoading />}>
        <BandHighlights band={hub.live} tours={tours} searchParams={searchParams} />
      </Suspense>
    </DetailPage>
  );
}
