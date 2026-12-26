import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AddressFilters } from "@/live/address-picker";
import { BandHighlights, BandHighlightsLoading } from "@/live/band-highlights-section";
import { BandPicker } from "@/live/band-picker";
import { liveStatsView, pickedBand } from "@/live/live-stats-page.helpers";
import { bandTours, liveSeriesList } from "@/live/queries";
import { ListNote } from "@/shared/list-page";
import type { SearchParams } from "@/shared/urls";

/** The band picker and the picked band's highlights, which wait for the address. */
export async function LiveStats({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [t, bands, raw] = await Promise.all([getTranslations(), liveSeriesList(), searchParams]);
  const band = pickedBand(raw, bands);
  const tours = band ? await bandTours(band.id) : [];
  const view = liveStatsView(bands, band, tours, t);
  return (
    <>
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
    </>
  );
}
