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

test("on a phone, Radio leads to the shows, whose tabs switch to their stats, which the menu marks as Stats", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  const tabs = page.getByRole("navigation", { name: "Radio pages" });
  await nav.getByRole("link", { name: "Radio" }).click();
  await expect(page).toHaveURL(/\/shows$/);
  await expect(nav.getByRole("link", { name: "Radio" })).toHaveAttribute("aria-current", "page");
  await expect(tabs.getByRole("link", { name: "Shows" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Radio show stats" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Radio show stats");
  await expect(tabs.getByRole("link", { name: "Radio show stats" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Stats" })).toHaveAttribute("aria-current", "page");
});
