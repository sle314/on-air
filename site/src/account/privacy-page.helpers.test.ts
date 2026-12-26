import { describe, expect, it } from "vitest";
import { privacyPageView } from "@/account/privacy-page.helpers";
import { t } from "@/testing/translate";

describe("privacyPageView", () => {
  it("gives every section, Google's data among them", () => {
    const view = privacyPageView(t, undefined);
    expect(view.sections.map((section) => section.key)).toEqual([
      "browsing",
      "signIn",
      "google",
      "marks",
      "cookies",
      "delete",
    ]);
    expect(view.contact).toBeNull();
  });

  it("says where to ask once a contact is set", () => {
    const view = privacyPageView(t, "https://issues.example/new");
    expect(view.contact).toEqual({
      title: "contact.title",
      text: "contact.text",
      link: "contact.link",
      href: "https://issues.example/new",
    });
  });
});
