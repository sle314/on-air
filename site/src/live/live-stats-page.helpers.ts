import type { Translate } from "@/i18n/index";
import type { LiveSeries } from "@/live/queries";
import { firstParam, LIVE_STATS_PATH, type SearchParams } from "@/shared/urls";

/** The address parameter naming the band, by its artist's slug. */
export const BAND_PARAM = "band";

export interface BandChoice {
  slug: string;
  name: string;
}

/** A band's stats on the tab at `path`, none of the last band's filters kept. */
export const liveStatsHref = (slug: string, path = LIVE_STATS_PATH) =>
  `${path}?${new URLSearchParams({ [BAND_PARAM]: slug })}`;

/** The band the address names, when it is one with concerts. */
export function pickedBand(raw: SearchParams, bands: LiveSeries[]): LiveSeries | null {
  const slug = firstParam(raw, BAND_PARAM);
  return bands.find((band) => band.artistSlug === slug) ?? null;
}

export type LiveStatsText = Translate<
  | "liveStats.band"
  | "liveStats.findBand"
  | "liveStats.noBand"
  | "liveStats.pickBand"
  | "liveStats.everyBand"
>;

/** The live stats page's band field: every band to pick from by name. */
export function liveStatsView(bands: LiveSeries[], band: LiveSeries | null, t: LiveStatsText) {
  const choices = bands
    .map((one) => ({ slug: one.artistSlug, name: one.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    bands: choices,
    picked: choices.find((one) => one.slug === band?.artistSlug) ?? null,
    label: t("liveStats.band"),
    pickerText: {
      placeholder: t("liveStats.findBand"),
      open: t("liveStats.everyBand"),
      none: t("liveStats.noBand"),
    },
    pickBand: t("liveStats.pickBand"),
  };
}
