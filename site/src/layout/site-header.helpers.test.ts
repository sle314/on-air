import { describe, expect, it } from "vitest";
import { siteHeaderView } from "@/layout/site-header.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

describe("siteHeaderView", () => {
  it("names each page in the menu", () => {
    expect(siteHeaderView(t, false).navLabels).toEqual({
      shows: "nav.shows",
      stats: "nav.stats",
      live: "nav.live",
      incomplete: "nav.incomplete",
    });
  });

  it("names each theme, and the toggle after the theme it is on", () => {
    const view = siteHeaderView(t, false);
    expect(view.themeLabels).toEqual({
      system: "theme.system",
      light: "theme.light",
      dark: "theme.dark",
    });
    expect(view.toggleLabels).toEqual({
      system: 'theme.toggle {"current":"theme.system"}',
      light: 'theme.toggle {"current":"theme.light"}',
      dark: 'theme.toggle {"current":"theme.dark"}',
    });
  });

  it("offers sign-in only when it is configured", () => {
    expect(siteHeaderView(t, false).accountLabels).toBeNull();
    expect(siteHeaderView(t, true).accountLabels).toEqual({
      signIn: "account.signIn",
      signOut: "account.signOut",
      mine: "account.mine",
    });
  });
});
