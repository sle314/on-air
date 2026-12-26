import { getTranslations } from "next-intl/server";
import { AccountMenu } from "@/account/account-menu";
import { signInOn } from "@/account/sign-in-settings";
import { siteHeaderView } from "@/layout/site-header.helpers";
import {
  HomeLink,
  SiteHeaderBar,
  SiteHeaderRow,
  SiteMark,
  SiteName,
} from "@/layout/site-header.style";
import { SiteNav } from "@/layout/site-nav";
import { ThemeToggle } from "@/layout/theme-toggle";
import { SearchBox } from "@/search/search-box";

export async function SiteHeader() {
  const t = await getTranslations();
  const view = siteHeaderView(t, signInOn());
  return (
    <SiteHeaderBar>
      <SiteHeaderRow>
        <HomeLink href="/">
          <SiteMark />
          <SiteName>{t("site.name")}</SiteName>
        </HomeLink>
        <SiteNav label={t("nav.label")} labels={view.navLabels} />
        <SearchBox label={t("search.label")} searching={t("search.searching")} />
        <ThemeToggle
          labels={view.themeLabels}
          switchLabels={view.switchLabels}
          chooseLabel={view.chooseLabel}
        />
        {view.accountLabels ? <AccountMenu labels={view.accountLabels} /> : null}
      </SiteHeaderRow>
    </SiteHeaderBar>
  );
}
