import type { Page, Request } from "@playwright/test";
import { signInAs } from "./sign-in";
import { expect, test } from "./test";

const isServerAction = (request: Request) =>
  request.method() === "POST" && request.headers()["next-action"] !== undefined;

/** The address of each kind of page a star is on, reached the way a visitor would. */
async function pagesWithStars(page: Page) {
  await page.goto("/shows/sample-show/episodes");
  await page.getByRole("main").getByRole("link", { name: "Dec 5, 2025", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const episode = new URL(page.url()).pathname;
  await page.goto("/shows/sample-show");
  await page.getByRole("link", { name: "Texas Sun" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Texas Sun" })).toBeVisible();
  const song = new URL(page.url()).pathname;
  return { show: "/shows/sample-show", episode, song, artist: "/artists/leon-bridges" };
}

test("a visitor not signed in sees no star, the server draws none, and nothing is asked", async ({
  page,
  request,
}) => {
  const paths = Object.values(await pagesWithStars(page));
  const asked: string[] = [];
  page.on("request", (sent) => {
    if (isServerAction(sent)) asked.push(sent.url());
  });
  for (const path of paths) {
    expect(await (await request.get(path)).text()).not.toContain("data-favorite-star");
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[data-favorite-star]")).toHaveCount(0);
  }
  expect(asked).toEqual([]);
});

test("a signed-in visitor stars a song and an artist from their pages, and they stay starred", async ({
  page,
  context,
}) => {
  const { song, artist } = await pagesWithStars(page);
  await signInAs(context);
  for (const path of [song, artist]) {
    await page.goto(path);
    const star = page.locator("[data-favorite-star]");
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await expect(star).toBeEnabled();
    await Promise.all([
      page.waitForResponse((response) => isServerAction(response.request())),
      star.click(),
    ]);
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(star).toHaveAttribute("aria-pressed", "true");
  }
  await page.goto(artist);
  await expect(page.getByRole("button", { name: "Favorite: Leon Bridges" })).toBeVisible();
  await page.goto(song);
  await expect(page.getByRole("button", { name: /^Favorite: Texas Sun – / })).toBeVisible();
});
