import { accountLabels } from "@/account/account-menu.helpers";
import type { Translate } from "@/i18n/index";
import type { NavKey } from "@/layout/site-nav.helpers";
import type { ThemeLabels } from "@/layout/theme-toggle.helpers";

type SiteHeaderText = Translate<
  | `nav.${NavKey}`
  | "theme.system"
  | "theme.light"
  | "theme.dark"
  | "theme.colorful"
  | "theme.toggle"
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
      shows: t("nav.shows"),
      live: t("nav.live"),
      incomplete: t("nav.incomplete"),
    } satisfies Record<NavKey, string>,
    themeLabels: themes,
    toggleLabels: {
      system: t("theme.toggle", { current: themes.system }),
      light: t("theme.toggle", { current: themes.light }),
      dark: t("theme.toggle", { current: themes.dark }),
      colorful: t("theme.toggle", { current: themes.colorful }),
    } satisfies ThemeLabels,
    accountLabels: signIn ? accountLabels(t) : null,
  };
}
