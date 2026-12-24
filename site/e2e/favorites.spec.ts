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
    const html = await (await request.get(path)).text();
    expect(html).not.toContain("data-favorite-star");
    expect(html).not.toContain("data-row-favorite-star");
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[data-favorite-star], [data-row-favorite-star]")).toHaveCount(0);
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

test("a signed-in visitor stars an artist from a list, and its page shows it starred", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.goto("/shows/sample-show/artists");
  const star = page.getByRole("button", { name: "Favorite: Leon Bridges", exact: true });
  await expect(star).toBeEnabled();
  await Promise.all([
    page.waitForResponse((response) => isServerAction(response.request())),
    star.click(),
  ]);
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.goto("/artists/leon-bridges");
  await expect(page.locator("[data-favorite-star]")).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Favorite: Texas Sun – Khruangbin & Leon Bridges" }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("on a phone, a row's star stays on screen, on the line of its count", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.setViewportSize({ width: 375, height: 800 });
  const { song } = await pagesWithStars(page);
  await page.goto(song);
  const airing = page.getByRole("main").getByRole("listitem").filter({ hasText: "Dec 5, 2025" });
  const star = airing.locator("[data-row-favorite-star]");
  await expect(star).toBeVisible();
  const listen = airing.getByRole("link", { name: /^Listen to / });
  for (const box of [await star.boundingBox(), await listen.boundingBox()]) {
    expect(box).not.toBeNull();
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);
  }
  const middle = async (locator: typeof star) => {
    const box = await locator.boundingBox();
    return (box?.y ?? 0) + (box?.height ?? 0) / 2;
  };
  const count = airing.getByText("2 plays", { exact: true });
  expect(Math.abs((await middle(star)) - (await middle(count)))).toBeLessThanOrEqual(2);
  // The title may wrap, but stays left of where the song plays.
  const title = await airing.getByRole("link", { name: "Dec 5, 2025", exact: true }).boundingBox();
  const at = await airing.getByText(/^appears at/).boundingBox();
  expect((title?.x ?? 0) + (title?.width ?? 0)).toBeLessThanOrEqual(at?.x ?? 0);
});

test("on a phone, the stars of an opened row's rows stay on screen", async ({ page, context }) => {
  await signInAs(context);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/shows/sample-show/episodes");
  await page.getByRole("button", { name: "What’s under Dec 5, 2025" }).click();
  const episode = page.getByRole("main").getByRole("listitem").filter({ hasText: "Dec 5, 2025" });
  const stars = episode.getByRole("listitem").locator("[data-row-favorite-star]");
  await expect(stars.first()).toBeVisible();
  for (const box of await Promise.all((await stars.all()).map((one) => one.boundingBox()))) {
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);
  }
});

test("a visitor signs in to find what they starred on Favorites, and removes it there", async ({
  page,
  context,
}) => {
  const { song, artist } = await pagesWithStars(page);
  await page.goto("/me/favorites");
  await expect(page.getByText("Sign in to see your favorites.")).toBeVisible();
  await signInAs(context);
  await page.goto("/me/favorites");
  await expect(page.getByText("You haven't starred anything yet.")).toBeVisible();

  for (const path of [song, artist]) {
    await page.goto(path);
    const star = page.locator("[data-favorite-star]");
    await expect(star).toBeEnabled();
    await Promise.all([
      page.waitForResponse((response) => isServerAction(response.request())),
      star.click(),
    ]);
    await expect(star).toHaveAttribute("aria-pressed", "true");
  }

  await page.getByRole("link", { name: "Mine", exact: true }).click();
  await page.getByRole("link", { name: "Favorites", exact: true }).click();
  const songs = page.getByRole("region", { name: "Songs" });
  const artists = page.getByRole("region", { name: "Artists" });
  await expect(songs.getByRole("link", { name: "Texas Sun" })).toBeVisible();
  await expect(artists.getByRole("link", { name: "Leon Bridges" })).toBeVisible();

  await songs.getByRole("button", { name: /^Remove Texas Sun/ }).click();
  await expect(songs).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Artists" })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("region", { name: "Songs" })).toHaveCount(0);
  await expect(artists.getByRole("link", { name: "Leon Bridges" })).toBeVisible();
});
