import { MINE_FAVORITES_PATH, MINE_HIGHLIGHTS_SEGMENT, MINE_PATH } from "@/account/mine.helpers";
import type { Translate } from "@/i18n/index";
import type { SegmentTab } from "@/shared/segment-tabs.helpers";

export function mineLayoutView(
  t: Translate<
    "mine.title" | "mine.intro" | "mine.tabs.label" | "mine.tabs.concerts" | "mine.tabs.favorites"
  >,
) {
  const tabs: SegmentTab[] = [
    {
      segment: null,
      within: [MINE_HIGHLIGHTS_SEGMENT],
      href: MINE_PATH,
      text: t("mine.tabs.concerts"),
    },
    { segment: "favorites", href: MINE_FAVORITES_PATH, text: t("mine.tabs.favorites") },
  ];
  return { title: t("mine.title"), intro: t("mine.intro"), tabsLabel: t("mine.tabs.label"), tabs };
}
