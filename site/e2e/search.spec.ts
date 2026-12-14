import { expect, test } from "@playwright/test";

test("searching from the header finds songs and artists", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("searchbox", { name: "Search songs and artists" });
  await box.fill("balasevic");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=balasevic$/);
  await expect(page.getByRole("heading", { name: "Results for “balasevic”" })).toBeVisible();
  await page.getByRole("link", { name: "Ne lomite mi bagrenje" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Ne lomite mi bagrenje" }),
  ).toBeVisible();
});

test("a query too short to search says so", async ({ page }) => {
  await page.goto("/search?q=!");
  await expect(page.getByText("Type at least two letters or digits.")).toBeVisible();
});

test("a search with no match says so", async ({ page }) => {
  await page.goto("/search?q=zzzz");
  await expect(page.getByText("Nothing played matches that.")).toBeVisible();
});
