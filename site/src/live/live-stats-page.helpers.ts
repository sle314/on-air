import type { Translate } from "@/i18n/index";
import type { LiveSeries, Tour } from "@/live/queries";
import { type TourText, tourFilterView } from "@/live/tours.helpers";
import { firstParam, LIVE_STATS_PATH, type SearchParams } from "@/shared/urls";

/** The address parameter naming the band, by its artist's slug. */
export const BAND_PARAM = "band";

export interface BandChoice {
  slug: string;
  name: string;
}

export const liveStatsHref = (slug: string) =>
  `${LIVE_STATS_PATH}?${new URLSearchParams({ [BAND_PARAM]: slug })}`;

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
> &
  TourText;

/** The live stats page: every band to pick from by name, and the picked band's tour filter. */
export function liveStatsView(
  bands: LiveSeries[],
  band: LiveSeries | null,
  tours: Tour[],
  t: LiveStatsText,
) {
  const choices = bands
    .map((one) => ({ slug: one.artistSlug, name: one.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    bands: choices,
    picked: choices.find((one) => one.slug === band?.artistSlug) ?? null,
    pickerText: {
      label: t("liveStats.band"),
      placeholder: t("liveStats.findBand"),
      open: t("liveStats.everyBand"),
      none: t("liveStats.noBand"),
    },
    pickBand: t("liveStats.pickBand"),
    tourPickers: tourFilterView(tours, t).pickers,
  };
}
