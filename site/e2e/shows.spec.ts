import { expect, test } from "@playwright/test";

test("the home page lists shows and opens one", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Sample Show/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Show" })).toBeVisible();
  await expect(page.getByText("5 of 6 episodes analysed · 1 incomplete")).toBeVisible();
  await expect(page.getByRole("link", { name: "Red Right Hand" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Leon Bridges" })).toBeVisible();
});

test("an unknown show is not found", async ({ page }) => {
  await page.goto("/shows/missing");
  await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  // Streamed pages have already sent 200, so the page itself keeps search engines away.
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
});

test("the theme toggle cycles system, light and dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  const toggle = page.getByRole("button", { name: /Change theme/ });
  await expect(toggle).toHaveAccessibleName("Change theme: System theme");
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Change theme: Light theme");
  await expect(html).not.toHaveClass(/dark/);
  await toggle.click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);
});
