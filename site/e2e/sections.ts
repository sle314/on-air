import { expect, type Locator, type Page, type Route } from "@playwright/test";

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
  const apply = page.getByRole("button", { name: "Filter" });
  await apply.click();
  // Applied in place, the dropdown closes rather than stay over the results.
  await expect(apply).toBeHidden();
}

const PIXEL =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/** The fixtures' image addresses are made up, and an image that fails to load removes itself;
 * serve a pixel for them so a test can find the image. */
export async function serveImages(page: Page, url: string) {
  await page.route(url, servePixel);
}

/** Answers a request with a one-pixel image. */
export const servePixel = (route: Route) =>
  route.fulfill({ contentType: "image/png", body: Buffer.from(PIXEL, "base64") });

/** A field once React has hydrated it: used earlier, on a slow machine, the change is dropped
 * and nothing loads. */
export async function hydrated(field: Locator): Promise<Locator> {
  await expect
    .poll(() =>
      field.evaluate((input) => Object.keys(input).some((key) => key.startsWith("__reactProps$"))),
    )
    .toBe(true);
  return field;
}

export const fromField = (page: Page) => hydrated(page.getByLabel("From", { exact: true }));
