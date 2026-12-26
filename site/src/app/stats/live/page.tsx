import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AddressFilters } from "@/live/address-picker";
import { BandHighlights, BandHighlightsLoading } from "@/live/band-highlights-section";
import { BandPicker } from "@/live/band-picker";
import { HIDDEN } from "@/live/live-seo";
import { liveStatsView, pickedBand } from "@/live/live-stats-page.helpers";
import { LiveStatsStack } from "@/live/live-stats-page.style";
import { bandTours, liveSeriesList } from "@/live/queries";
import { pageMetadata } from "@/seo/metadata";
import { ListNote, ListPageHeader } from "@/shared/list-page";
import { SwitchLinks } from "@/shared/switch-links";
import { LIVE_STATS_PATH, type SearchParams } from "@/shared/urls";

interface Props {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  const metadata = await pageMetadata({
    title: t("liveStats.title"),
    description: t("liveStats.intro"),
    path: LIVE_STATS_PATH,
  });
  return { ...metadata, ...HIDDEN };
}

/** A band's live highlights, the band picked by name rather than from its page. */
export default async function LiveStatsPage({ searchParams }: Props) {
  const [t, bands, raw] = await Promise.all([getTranslations(), liveSeriesList(), searchParams]);
  const band = pickedBand(raw, bands);
  const tours = band ? await bandTours(band.id) : [];
  const view = liveStatsView(bands, band, tours, t);
  return (
    <LiveStatsStack>
      <ListPageHeader title={view.title} intro={view.intro} />
      <SwitchLinks label={view.switched.label} choices={view.switched.choices} />
      <BandPicker bands={view.bands} picked={view.picked} text={view.pickerText} />
      {band ? (
        <Suspense key={band.id} fallback={<BandHighlightsLoading />}>
          <AddressFilters pickers={view.tourPickers}>
            <BandHighlights band={band} tours={tours} searchParams={searchParams} />
          </AddressFilters>
        </Suspense>
      ) : (
        <ListNote>{view.pickBand}</ListNote>
      )}
    </LiveStatsStack>
  );
}
