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
