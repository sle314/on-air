import { expect, test } from "@playwright/test";
import { section } from "./sections";

test("a song links to its artists and the episodes that played it", async ({ page }) => {
  await page.goto("/shows/sample-show");
  await page.getByRole("link", { name: "Texas Sun" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Texas Sun" })).toBeVisible();
  await expect(page.getByText("2 plays · 1 episode")).toBeVisible();
  const played = section(page, "Where it was played");
  await expect(
    played.getByRole("link", { name: "Listen to Dec 5, 2025 on Mixcloud" }),
  ).toHaveAttribute("target", "_blank");
  // Its episodes would only list songs again, this one among them.
  await expect(played.getByRole("button", { name: /^What’s under/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Leon Bridges" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Leon Bridges" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Texas Sun" })).toBeVisible();
});

test("a non-Latin artist URL opens as linked", async ({ page }) => {
  await page.goto("/shows/sample-show");
  await section(page, "Most played artists").getByRole("link", { name: "Цеца" }).click();
  await expect(page).toHaveURL(/\/artists\/%D1%86%D0%B5%D1%86%D0%B0$/);
  await expect(page.getByRole("heading", { level: 1, name: "Цеца" })).toBeVisible();
});

test("pages the build left out still open", async ({ page }) => {
  await page.goto("/shows/sample-show/episodes");
  const oldest = await page.locator('main a[href$="-2025-11-07"]').first().getAttribute("href");
  if (!oldest) throw new Error("the oldest episode has no link");
  const pages = [
    { path: "/songs/queen-crown-jewels", title: "Crown Jewels" },
    { path: "/artists/%D1%86%D0%B5%D1%86%D0%B0", title: "Цеца" },
    { path: oldest, title: "Sample Show - 07112025" },
  ];
  for (const { path, title } of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  }
});

test("addresses that name nothing are not found", async ({ page }) => {
  for (const path of ["/songs/no-such-song", "/artists/no-such-artist", "/episodes/0-x"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
});

test("a song links to its other versions", async ({ page }) => {
  await page.goto("/search?q=queen");
  await page.getByRole("link", { name: "Somebody To Love", exact: true }).click();
  await expect(page.getByText("3 plays of all versions")).toBeVisible();
  await page.getByRole("link", { name: "Somebody To Love (Live)" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Somebody To Love (Live)" }),
  ).toBeVisible();
});
