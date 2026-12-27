import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FilterField } from "@/shared/filter-field";
import { FilterPanel } from "@/shared/filter-panel";
import { ListNote, ListPageHeader } from "@/shared/list-page";
import { SwitchLinks } from "@/shared/switch-links";
import { listShows } from "@/show/queries";
import { ShowPicker } from "@/stats/show-picker";
import { StatsPage as StatsFrame, StatsLoading } from "@/stats/stats-frame";
import { statsSwitch } from "@/stats/stats-switch.helpers";
import { ShowPromptStack } from "@/stats/stats-view.style";

const SHOW_FIELD_ID = "stats-show";

/** The radio stats page: a show picked here opens its stats on its own page. */
export async function StatsPage() {
  const t = await getTranslations();
  const switched = statsSwitch("radio", t);
  return (
    <StatsFrame>
      <ListPageHeader title={t("stats.title")} intro={t("stats.intro")} />
      <SwitchLinks label={switched.label} choices={switched.choices} />
      <Suspense fallback={<StatsLoading />}>
        <ShowField />
      </Suspense>
    </StatsFrame>
  );
}

async function ShowField() {
  const [t, shows] = await Promise.all([getTranslations(), listShows()]);
  return (
    <ShowPromptStack>
      <FilterPanel>
        <FilterField id={SHOW_FIELD_ID} label={t("stats.show")}>
          <ShowPicker id={SHOW_FIELD_ID} shows={shows} placeholder={t("stats.selectShow")} />
        </FilterField>
      </FilterPanel>
      <ListNote>{t("stats.pickShow")}</ListNote>
    </ShowPromptStack>
  );
}
