import { getTranslations } from "next-intl/server";
import { PRIVACY } from "@/account/privacy-page.helpers";
import { FooterLink, SiteFooterBar } from "@/layout/site-footer.style";

/** Says where the privacy notice is. */
export async function SiteFooter() {
  const t = await getTranslations("footer");
  return (
    <SiteFooterBar>
      <FooterLink href={PRIVACY}>{t("privacy")}</FooterLink>
    </SiteFooterBar>
  );
}
