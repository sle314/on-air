import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BandPicker } from "@/live/band-picker";
import { BandStats } from "@/live/band-stats";
import { liveStatsView, pickedBand } from "@/live/live-stats-page.helpers";
import { liveSeriesList } from "@/live/queries";
import { FilterPanel } from "@/shared/filter-panel";
import { ListNote, ListPageHeader } from "@/shared/list-page";
import { SwitchLinks } from "@/shared/switch-links";
import { LIVE_STATS_PATH, LIVE_STATS_PLAYED_PATH, type SearchParams } from "@/shared/urls";
import { FilterField } from "@/stats/stats-filters";
import { StatsBody, StatsLoading, StatsPage } from "@/stats/stats-frame";
import { statsSwitch } from "@/stats/stats-switch.helpers";

const BAND_FIELD_ID = "live-stats-band";

/** The concert stats page's heading and switch, with the band's stats below once the address
 * is read. */
export async function LiveStatsPage({
  searchParams,
  tab,
}: {
  searchParams: Promise<SearchParams>;
  tab: "highlights" | "played";
}) {
  const t = await getTranslations();
  const switched = statsSwitch("live", t);
  return (
    <StatsPage>
      <ListPageHeader title={t("liveStats.title")} intro={t("liveStats.intro")} />
      <SwitchLinks label={switched.label} choices={switched.choices} />
      <Suspense fallback={<StatsLoading />}>
        <LiveStats searchParams={searchParams} tab={tab} />
      </Suspense>
    </StatsPage>
  );
}

/** A band's stats, the band picked by name in the filters. */
async function LiveStats({
  searchParams,
  tab,
}: {
  searchParams: Promise<SearchParams>;
  tab: "highlights" | "played";
}) {
  const [t, bands, raw] = await Promise.all([getTranslations(), liveSeriesList(), searchParams]);
  const band = pickedBand(raw, bands);
  const view = liveStatsView(bands, band, t);
  const bandField = (
    <FilterField id={BAND_FIELD_ID} label={view.label}>
      <BandPicker
        id={BAND_FIELD_ID}
        bands={view.bands}
        picked={view.picked}
        text={view.pickerText}
      />
    </FilterField>
  );
  if (!band) {
    return (
      <StatsBody>
        <FilterPanel>{bandField}</FilterPanel>
        <ListNote>{view.pickBand}</ListNote>
      </StatsBody>
    );
  }
  const tabs = { highlights: LIVE_STATS_PATH, played: LIVE_STATS_PLAYED_PATH, open: tab };
  return (
    <BandStats
      key={band.id}
      band={band}
      raw={raw}
      searchParams={searchParams}
      base={tabs[tab]}
      bandSlug={band.artistSlug}
      bandField={bandField}
      tabs={tabs}
    />
  );
}
