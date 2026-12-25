import { describe, expect, it } from "vitest";
import { siteHeaderView } from "@/layout/site-header.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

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
