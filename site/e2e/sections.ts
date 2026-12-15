import type { Page } from "@playwright/test";

/** The page section under a heading, so a name that appears in several lists is found once. */
export function section(page: Page, heading: string) {
  return page.locator("section", {
    has: page.getByRole("heading", { name: heading, exact: true }),
  });
}
