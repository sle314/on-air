import { getTranslations } from "next-intl/server";
import { SiteHeaderBar, SiteHeaderRow, SiteNameLink } from "@/layout/site-header.style";
import { SiteNav } from "@/layout/site-nav";
import { ThemeToggle } from "@/layout/theme-toggle";
import { SearchBox } from "@/search/search-box";

export async function SiteHeader() {
  const t = await getTranslations();
  return (
    <SiteHeaderBar>
      <SiteHeaderRow>
        <SiteNameLink href="/">{t("site.name")}</SiteNameLink>
        <SiteNav
          label={t("nav.label")}
          labels={{
            shows: t("nav.shows"),
            stats: t("nav.stats"),
            incomplete: t("nav.incomplete"),
          }}
        />
        <SearchBox label={t("search.label")} searching={t("search.searching")} />
        <ThemeToggle
          labels={{
            toggle: t("theme.toggle"),
            system: t("theme.system"),
            light: t("theme.light"),
            dark: t("theme.dark"),
          }}
        />
      </SiteHeaderRow>
    </SiteHeaderBar>
  );
}
