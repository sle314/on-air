import { expect, test } from "./test";

test("the main pages are a click away from anywhere, the current one marked", async ({ page }) => {
  await page.goto("/shows/sample-show/songs");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Radio" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  await expect(nav.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  await nav.getByRole("link", { name: "Incomplete" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Possibly incomplete episodes");
  await expect(nav.getByRole("link", { name: "Incomplete" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Radio" })).not.toHaveAttribute("aria-current");
});

test("on a phone, Radio leads to the shows and Stats to the stats, each marked in the menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Radio" }).click();
  await expect(page).toHaveURL(/\/shows$/);
  await expect(nav.getByRole("link", { name: "Radio" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Radio pages" })).toHaveCount(0);
  await nav.getByRole("link", { name: "Stats" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Concert stats");
  await expect(nav.getByRole("link", { name: "Stats" })).toHaveAttribute("aria-current", "page");
});
