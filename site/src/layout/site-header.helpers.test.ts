import { describe, expect, it } from "vitest";
import { siteHeaderView } from "@/layout/site-header.helpers";
import { t } from "@/testing/translate";

describe("siteHeaderView", () => {
  it("offers sign-in only when it is configured", () => {
    expect(siteHeaderView(t, false).accountLabels).toBeNull();
    expect(siteHeaderView(t, true).accountLabels).toEqual({
      signIn: "account.signIn",
      signOut: "account.signOut",
      mine: "account.mine",
    });
  });
});
