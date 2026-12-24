import type { Page, Request } from "@playwright/test";
import { section } from "./sections";
import { signInAs } from "./sign-in";
import { expect, test } from "./test";

const BAND = "/artists/the-sample-band";
const CONCERT = "Apr 12, 2025, Sample Hall, Sampletown, Croatia";

const isServerAction = (request: Request) =>
  request.method() === "POST" && request.headers()["next-action"] !== undefined;

/** Clicks and waits for the server to answer, as the button shows the change before it does. */
async function pressAndSave(page: Page, name: string): Promise<void> {
  // Disabled while the visitor's marks load, which is a server action too.
  await expect(page.getByRole("button", { name, exact: true })).toBeEnabled();
  // The page's favorites may still be loading too: wait, so the save's answer is the one heard.
  await page.waitForLoadState("networkidle");
  await Promise.all([
    page.waitForResponse((response) => isServerAction(response.request())),
    page.getByRole("button", { name, exact: true }).click(),
  ]);
}

test("a visitor not signed in sees no marks on concert lists, and the lists ask nothing", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (isServerAction(request)) asked.push(request.url());
  });
  // Each page settles first: a load would start only once the page's code has run.
  for (const path of [BAND, "/live"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: "Apr 12, 2025" }).first()).toBeVisible();
    await expect(page.locator("[data-concert-mark]")).toHaveCount(0);
  }
  await page.goto(`${BAND}/songs`);
  await page.getByRole("button", { name: "What’s under Sample Original" }).click();
  await expect(page.locator("main").getByRole("link", { name: "Apr 12, 2025" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-concert-mark]")).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("a signed-in visitor marks a concert from its band's list, and it stays marked everywhere", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.goto(BAND);
  const name = `I was there: ${CONCERT}`;
  await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await pressAndSave(page, name);
  await page.reload();
  await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goto("/live");
  const onLive = `I was there: The Sample Band, ${CONCERT}`;
  await expect(page.getByRole("button", { name: onLive, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("link", { name: "Apr 12, 2025" }).first().click();
  await expect(page.getByRole("button", { name: "I was there", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("a concert is marked from inside a band's song, opened in place", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.goto(`${BAND}/songs`);
  await page.getByRole("button", { name: "What’s under Sample Original" }).click();
  const name = `I was there: ${CONCERT}`;
  await pressAndSave(page, name);
  await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("on a phone a concert row keeps its title clear of its mark, with nothing to scroll", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await signInAs(context);
  await page.goto("/live");
  const concerts = section(page, "Concerts");
  const mark = concerts.getByRole("button", {
    name: `I was there: The Sample Band, ${CONCERT}`,
    exact: true,
  });
  await expect(mark).toBeVisible();
  const title = concerts.getByRole("link", { name: "Apr 12, 2025" });
  const [markBox, titleBox] = [await mark.boundingBox(), await title.boundingBox()];
  expect(markBox && titleBox && titleBox.x + titleBox.width <= markBox.x).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const row = concerts.getByRole("listitem").filter({ has: mark });
  await expect(row.getByText("3 songs")).toBeHidden();
});

test("a concert list says so when the visitor's marks can't be loaded", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.route("**/*", (route) =>
    isServerAction(route.request()) ? route.abort() : route.fallback(),
  );
  await page.goto("/live");
  await expect(section(page, "Concerts").getByRole("alert")).toHaveText(
    "Your marks couldn't be loaded, so no concert here shows one. Reload the page to try again.",
  );
  await expect(section(page, "Bands").getByRole("alert")).toHaveText(
    "Your favorites couldn't be loaded, so no row here shows a star. Reload the page to try again.",
  );
  await expect(page.locator("[data-concert-mark]")).toHaveCount(0);
});
