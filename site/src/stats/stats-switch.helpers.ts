import type { Translate } from "@/i18n/index";
import type { SwitchChoice } from "@/shared/switch-links";
import { LIVE_STATS_PATH } from "@/shared/urls";
import { STATS_PATHS } from "@/stats/stats-query";

export type StatsSwitchText = Translate<
  "statsSwitch.label" | "statsSwitch.radio" | "statsSwitch.live"
>;

/** The switch between the radio's stats and the bands', the open one current. */
export function statsSwitch(open: "radio" | "live", t: StatsSwitchText) {
  const choices: SwitchChoice[] = [
    {
      key: "live",
      icon: "live",
      text: t("statsSwitch.live"),
      href: LIVE_STATS_PATH,
      current: open === "live",
    },
    {
      key: "radio",
      icon: "radio",
      text: t("statsSwitch.radio"),
      href: STATS_PATHS.highlights,
      current: open === "radio",
    },
  ];
  return { label: t("statsSwitch.label"), choices };
}
