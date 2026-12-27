import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BandPicker } from "@/live/band-picker";
import { liveStatsView } from "@/live/live-stats-page.helpers";
import { liveSeriesList } from "@/live/queries";
import { FilterField } from "@/shared/filter-field";
import { FilterPanel } from "@/shared/filter-panel";
import { ListNote, ListPageHeader } from "@/shared/list-page";
import { SwitchLinks } from "@/shared/switch-links";
import { StatsBody, StatsLoading, StatsPage } from "@/stats/stats-frame";
import { statsSwitch } from "@/stats/stats-switch.helpers";

const BAND_FIELD_ID = "live-stats-band";

/** The concert stats page: a band picked by name opens its stats on its own page. */
export async function LiveStatsPage() {
  const t = await getTranslations();
  const switched = statsSwitch("live", t);
  return (
    <StatsPage>
      <ListPageHeader title={t("liveStats.title")} intro={t("liveStats.intro")} />
      <SwitchLinks label={switched.label} choices={switched.choices} />
      <Suspense fallback={<StatsLoading />}>
        <BandField />
      </Suspense>
    </StatsPage>
  );
}

async function BandField() {
  const [t, bands] = await Promise.all([getTranslations(), liveSeriesList()]);
  const view = liveStatsView(bands, t);
  return (
    <StatsBody>
      <FilterPanel>
        <FilterField id={BAND_FIELD_ID} label={view.label}>
          <BandPicker id={BAND_FIELD_ID} bands={view.bands} picked={null} text={view.pickerText} />
        </FilterField>
      </FilterPanel>
      <ListNote>{view.pickBand}</ListNote>
    </StatsBody>
  );
}
