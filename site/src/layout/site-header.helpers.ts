import type { Translate } from "@/i18n/index";
import type { NavKey } from "@/layout/site-nav.helpers";
import type { ThemeLabels } from "@/layout/theme-toggle.helpers";

type SiteHeaderText = Translate<
  `nav.${NavKey}` | "theme.system" | "theme.light" | "theme.dark" | "theme.toggle"
>;

export function siteHeaderView(t: SiteHeaderText) {
  const themes: ThemeLabels = {
    system: t("theme.system"),
    light: t("theme.light"),
    dark: t("theme.dark"),
  };
  return {
    navLabels: {
      shows: t("nav.shows"),
      stats: t("nav.stats"),
      live: t("nav.live"),
      incomplete: t("nav.incomplete"),
    } satisfies Record<NavKey, string>,
    themeLabels: themes,
    toggleLabels: {
      system: t("theme.toggle", { current: themes.system }),
      light: t("theme.toggle", { current: themes.light }),
      dark: t("theme.toggle", { current: themes.dark }),
    } satisfies ThemeLabels,
  };
}
