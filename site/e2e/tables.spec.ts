import { fromField, hydrated } from "./sections";
import { expect, test } from "./test";

test("the songs tab sorts and filters by the artist's letter", async ({ page }) => {
  await page.goto("/shows/sample-show/songs");
  const sections = page.getByRole("navigation", { name: "Show sections" });
  await expect(sections.getByRole("link", { name: "Songs" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows.first()).toContainText("Red Right Hand");

  await page.getByRole("link", { name: "Title" }).click();
  await expect(page).toHaveURL(/\?sort=title$/);
  await expect(rows.first()).toContainText("Me and Giuliani");

  await page.getByRole("link", { name: "Other" }).click();
  await expect(page).toHaveURL(/letter=%23/);
  await expect(page.getByRole("link", { name: "Кукавица" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Red Right Hand" })).toHaveCount(0);
});

test("the artists tab sorts by name and says when a letter has nothing", async ({ page }) => {
  await page.goto("/shows/sample-show/artists?sort=name");
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows.first()).toContainText("Aretha Franklin");
  await expect(rows.last()).toContainText("Цеца");
  await page.goto("/shows/sample-show/artists?letter=q&sort=name");
  await expect(rows).toHaveCount(1);
  await page.goto("/shows/sample-show/artists?letter=x");
  await expect(page.getByText("Nothing under this letter.")).toBeVisible();
});

test("the songs tab counts only the chosen air dates, keeping them while sorting", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/songs");
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(page.getByRole("link", { name: "Texas Sun" })).toBeVisible();

  await (await fromField(page)).fill("2026-01-01");
  await expect(page).toHaveURL(/from=2026-01-01/);
  await (await hydrated(page.getByLabel("To", { exact: true }))).fill("2026-01-31");
  await expect(page).toHaveURL(/from=2026-01-01&to=2026-01-31/);
  await expect(page.getByRole("link", { name: "Texas Sun" })).toHaveCount(0);
  await expect(rows).toHaveCount(2);

  await page.getByRole("link", { name: "Title" }).click();
  await expect(page).toHaveURL(/sort=title&from=2026-01-01&to=2026-01-31$/);
  await expect(rows.first()).toContainText("Somebody To Love (Live)");

  await page.getByRole("link", { name: "Clear the start date" }).click();
  await expect(page).toHaveURL(/\?sort=title&to=2026-01-31$/);
  await page.getByRole("link", { name: "Clear the end date" }).click();
  await expect(page).toHaveURL(/\?sort=title$/);
  await expect(page.getByRole("link", { name: "Texas Sun" })).toBeVisible();
});

test("the episodes tab keeps to the chosen air dates", async ({ page }) => {
  await page.goto("/shows/sample-show/episodes");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Nov 7, 2025", exact: true })).toBeVisible();
  await (await fromField(page)).fill("2026-01-01");
  await expect(page).toHaveURL(/\/episodes\?from=2026-01-01$/);
  await expect(main.getByRole("link", { name: "Nov 7, 2025", exact: true })).toHaveCount(0);
});
