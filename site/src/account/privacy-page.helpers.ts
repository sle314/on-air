import type { Translate } from "@/i18n/index";

const SECTIONS = ["browsing", "signIn", "google", "marks", "cookies", "delete"] as const;
type Section = (typeof SECTIONS)[number];
type PrivacyText = Translate<`${Section | "contact"}.${"title" | "text"}` | "contact.link">;

export const PRIVACY = "/privacy";

/** The privacy page's sections, in order, then how to ask about it when a contact is set. */
export function privacyPageView(t: PrivacyText, contactUrl: string | undefined) {
  return {
    sections: SECTIONS.map((section) => ({
      key: section,
      title: t(`${section}.title`),
      text: t(`${section}.text`),
    })),
    contact: contactUrl
      ? {
          title: t("contact.title"),
          text: t("contact.text"),
          link: t("contact.link"),
          href: contactUrl,
        }
      : null,
  };
}
