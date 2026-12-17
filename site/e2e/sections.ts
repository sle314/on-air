import type { Locator, Page } from "@playwright/test";

/** The section under a heading, within `scope`, so a name that appears in several lists is
 * found once. */
export function section(scope: Page | Locator, heading: string) {
  const page = "keyboard" in scope ? scope : scope.page();
  return scope.locator("section", {
    has: page.getByRole("heading", { name: heading, exact: true }),
  });
}

/** Ticks countries in a page's country filter, keeping or leaving them out, and applies it. */
export async function filterCountries(
  page: Page,
  countries: string[],
  { except = false }: { except?: boolean } = {},
) {
  await page.getByText("From any country").click();
  for (const name of countries) {
    await page.getByRole("checkbox", { name }).check();
  }
  if (except) await page.getByRole("radio", { name: "All but these countries" }).check();
  await page.getByRole("button", { name: "Filter" }).click();
}
