import type { Translate } from "@/i18n/index";
import type { LiveSeries } from "@/live/queries";
import { artistStatsPath } from "@/shared/urls";

export interface BandChoice {
  slug: string;
  name: string;
}

/** The band's stats, opened from the page that picks a band. */
export const pickedBandHref = (slug: string) => artistStatsPath(slug, "highlights");

export type LiveStatsText = Translate<
  | "liveStats.band"
  | "liveStats.findBand"
  | "liveStats.noBand"
  | "liveStats.pickBand"
  | "liveStats.everyBand"
>;

/** The concert stats page's band field: every band to pick from by name. */
export function liveStatsView(bands: LiveSeries[], t: LiveStatsText) {
  const choices = bands
    .map((one) => ({ slug: one.artistSlug, name: one.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    bands: choices,
    label: t("liveStats.band"),
    pickerText: {
      placeholder: t("liveStats.findBand"),
      open: t("liveStats.everyBand"),
      none: t("liveStats.noBand"),
    },
    pickBand: t("liveStats.pickBand"),
  };
}
