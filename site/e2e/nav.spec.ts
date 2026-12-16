import { expect, test } from "@playwright/test";

test("the main pages are a click away from anywhere, the current one marked", async ({ page }) => {
  await page.goto("/shows/sample-show/songs");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Shows" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Incomplete" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Possibly incomplete episodes");
  await expect(nav.getByRole("link", { name: "Incomplete" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Shows" })).not.toHaveAttribute("aria-current");
});

test("on a phone the links show only their icons and keep their names", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto("/");
  const stats = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stats" });
  await expect(stats.getByText("Stats")).toHaveCSS("position", "absolute");
  await stats.click();
  await expect(page).toHaveURL(/\/stats$/);
});
