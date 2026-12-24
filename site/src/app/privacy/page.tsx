import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { privacyPageView } from "@/account/privacy-page.helpers";
import {
  PrivacyContactLink,
  PrivacyHeading,
  PrivacySection,
  PrivacyText,
} from "@/account/privacy-page.style";
import { DetailPage } from "@/shared/detail-page";
import { ListPageHeader } from "@/shared/list-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return { title: t("title") };
}

/** What the site keeps about a visitor. Served even with sign-in off, as Google's consent
 * screen needs the page before sign-in can be turned on. */
export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  const view = privacyPageView(t, process.env.PRIVACY_CONTACT_URL);
  return (
    <DetailPage>
      <ListPageHeader title={t("title")} intro={t("intro")} />
      {view.sections.map((section) => (
        <PrivacySection key={section.key}>
          <PrivacyHeading>{section.title}</PrivacyHeading>
          <PrivacyText>{section.text}</PrivacyText>
        </PrivacySection>
      ))}
      {view.contact && (
        <PrivacySection>
          <PrivacyHeading>{view.contact.title}</PrivacyHeading>
          <PrivacyText>{view.contact.text}</PrivacyText>
          <PrivacyContactLink href={view.contact.href}>{view.contact.link}</PrivacyContactLink>
        </PrivacySection>
      )}
    </DetailPage>
  );
}
