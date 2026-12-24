import { getTranslations } from "next-intl/server";
import { PRIVACY } from "@/account/privacy-page.helpers";
import {
  FooterAbout,
  FooterLink,
  FooterLinks,
  FooterName,
  SiteFooterBar,
} from "@/layout/site-footer.style";

/** What the site is, and where its privacy notice is. */
export async function SiteFooter() {
  const t = await getTranslations();
  return (
    <SiteFooterBar>
      <FooterAbout>
        <FooterName>{t("site.name")}</FooterName>
        {t("site.description")}
      </FooterAbout>
      <FooterLinks>
        <FooterLink href={PRIVACY}>{t("footer.privacy")}</FooterLink>
      </FooterLinks>
    </SiteFooterBar>
  );
}
