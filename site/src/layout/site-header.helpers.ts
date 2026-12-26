import { accountLabels } from "@/account/account-menu.helpers";
import type { Translate } from "@/i18n/index";
import type { NavKey } from "@/layout/site-nav.helpers";
import { nextTheme, type ThemeLabels } from "@/layout/theme-toggle.helpers";

type SiteHeaderText = Translate<
  | `nav.${NavKey}`
  | "theme.system"
  | "theme.light"
  | "theme.dark"
  | "theme.colorful"
  | "theme.switch"
  | "theme.choose"
  | "account.signIn"
  | "account.signOut"
  | "account.mine"
>;

/** `signIn` says whether sign-in is configured; without it the header offers none. */
export function siteHeaderView(t: SiteHeaderText, signIn: boolean) {
  const themes: ThemeLabels = {
    system: t("theme.system"),
    light: t("theme.light"),
    dark: t("theme.dark"),
    colorful: t("theme.colorful"),
  };
  return {
    navLabels: {
      home: t("nav.home"),
      live: t("nav.live"),
      shows: t("nav.shows"),
      stats: t("nav.stats"),
      incomplete: t("nav.incomplete"),
    } satisfies Record<NavKey, string>,
    themeLabels: themes,
    switchLabels: {
      system: t("theme.switch", { current: themes.system, next: themes[nextTheme("system")] }),
      light: t("theme.switch", { current: themes.light, next: themes[nextTheme("light")] }),
      dark: t("theme.switch", { current: themes.dark, next: themes[nextTheme("dark")] }),
      colorful: t("theme.switch", {
        current: themes.colorful,
        next: themes[nextTheme("colorful")],
      }),
    } satisfies ThemeLabels,
    chooseLabel: t("theme.choose"),
    accountLabels: signIn ? accountLabels(t) : null,
  };
}
