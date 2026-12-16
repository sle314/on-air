import { expect, test } from "@playwright/test";
import { section } from "./sections";

test("stats count a show's episodes in a date range, then picked ones", async ({ page }) => {
  await page.goto("/shows/sample-show");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(page.getByLabel("Show", { exact: true })).toHaveValue("sample-show");
  await page.getByLabel("From", { exact: true }).fill("2026-01-01");
  await page.getByRole("button", { name: "Show stats" }).click();
  await expect(page).toHaveURL(/from=2026-01-01/);
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  const songs = section(page, "Most played songs");
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toBeVisible();

  await page.getByText("Pick episodes (3 in this range)").click();
  await page.getByRole("checkbox", { name: /Jan 9, 2026/ }).check();
  await page.getByRole("button", { name: "Stats for the picked episodes" }).click();
  await expect(page.getByText("Counted from 1 picked episode")).toBeVisible();
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toHaveCount(0);
  await expect(songs.getByRole("link", { name: "Кукавица" })).toBeVisible();

  await page.getByRole("link", { name: "Count every episode in the range" }).click();
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
});

test("highlights have their own tab, which keeps the filters", async ({ page }) => {
  await page.goto("/stats?show=sample-show&country=RS");
  await page
    .getByRole("navigation", { name: "Stats views" })
    .getByRole("link", { name: "Highlights" })
    .click();
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show&country=RS$/);
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(
    highlights.getByRole("link", { name: "Ne lomite mi bagrenje" }).first(),
  ).toBeVisible();
  await expect(highlights.getByText("Played together")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Most played songs" })).toHaveCount(0);

  await page.getByRole("link", { name: "Clear countries" }).click();
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show$/);
  await expect(highlights.getByText(/aired only once/)).toBeVisible();
  await expect(highlights.getByText("Played together")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Stats views" })
    .getByRole("link", { name: "Most played" })
    .click();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(page.getByRole("heading", { name: "Most played songs" })).toBeVisible();
});

test("an artist's or song's page opens its own highlights", async ({ page }) => {
  await page.goto("/shows/sample-show/songs");
  await page.getByRole("main").getByRole("link", { name: "Red Right Hand" }).click();
  await page.getByRole("link", { name: "See its highlights" }).click();
  await expect(page).toHaveURL(/\/stats\/highlights\?focus=/);
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(highlights.getByText(/^3 plays, number 1 of/)).toBeVisible();
  const before = highlights.locator("div.rounded-lg", { hasText: "Aired right before" });
  await expect(before.getByRole("link", { name: "Somebody To Love" })).toBeVisible();
  await expect(before.getByText("2 times")).toBeVisible();

  await page.getByLabel("Highlights for").fill("Queen");
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await expect(page).toHaveURL(/focus=Queen$/);
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();
  const songs = highlights.locator("div.rounded-lg", { hasText: "Most played songs" });
  await expect(songs.getByRole("listitem")).toHaveCount(2);

  await page.getByLabel("Highlights for").fill("Nobody");
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await expect(
    page.getByText("No artist or song called “Nobody” aired in these episodes."),
  ).toBeVisible();
  await page.getByRole("link", { name: "All artists and songs" }).click();
  await expect(highlights.getByText("Played together")).toBeVisible();
});
