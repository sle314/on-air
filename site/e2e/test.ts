import { test as base } from "@playwright/test";
import { servePixel } from "./sections";

export { expect } from "@playwright/test";

/** Playwright's test, with every request off the site answered here: pages show images from
 * outside hosts, and tests never reach real services. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/^https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/, (route) =>
      route.request().resourceType() === "image" ? servePixel(route) : route.abort(),
    );
    await use(context);
  },
});
