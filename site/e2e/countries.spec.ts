import { expect, test } from "@playwright/test";
import { section } from "./sections";

test("the songs tab keeps the songs from a former state", async ({ page }) => {
  await page.goto("/shows/sample-show/songs?sort=title");
  const rows = page.getByRole("main").getByRole("button", { name: /^What’s under/ });
  await page.getByText("From any country").click();
  await page.getByRole("checkbox", { name: "Yugoslavia" }).check();
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL(/\?sort=title&country=YU&except=$/);
  await expect(page.getByText("Only from Yugoslavia")).toBeVisible();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAccessibleName("What’s under Ne lomite mi bagrenje");
  await page.getByRole("link", { name: "Clear countries" }).click();
  await expect(page).toHaveURL(/\/songs\?sort=title$/);
  await expect(page.getByText("From any country")).toBeVisible();
  await expect(rows).not.toHaveCount(1);
});

test("the artists tab leaves out the chosen countries", async ({ page }) => {
  await page.goto("/shows/sample-show/artists");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Queen" })).toBeVisible();
  await page.getByText("From any country").click();
  await page.getByRole("checkbox", { name: "United Kingdom" }).check();
  await page.getByRole("checkbox", { name: "United States" }).check();
  await page.getByRole("radio", { name: "All but these countries" }).check();
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByText("From anywhere but United Kingdom and United States")).toBeVisible();
  for (const name of ["Queen", "Khruangbin", "Leon Bridges"]) {
    await expect(main.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
  await expect(main.getByRole("link", { name: "Цеца" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Đorđe Balašević" })).toBeVisible();
});

test("a song and an artist show where they come from", async ({ page }) => {
  await page.goto("/shows/sample-show/songs?country=YU");
  await page.getByRole("link", { name: "Ne lomite mi bagrenje" }).click();
  await expect(page.getByText("Serbia · Yugoslavia · First released 1985")).toBeVisible();
  await page.getByRole("link", { name: "Đorđe Balašević" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Đorđe Balašević" })).toBeVisible();
  await expect(
    page.getByRole("paragraph").filter({ hasText: /^Serbia · Yugoslavia$/ }),
  ).toBeVisible();
  const photo = page.getByRole("figure");
  await expect(photo.getByRole("img", { name: "Đorđe Balašević" })).toHaveAttribute(
    "src",
    "https://upload.wikimedia.org/sample/400px-balasevic.jpg",
  );
  await expect(photo).toContainText("Photo: Sample Author, CC BY-SA 3.0");
  await expect(photo.getByRole("link", { name: "Sample Author" })).toHaveAttribute(
    "href",
    "https://commons.wikimedia.org/wiki/File:Balasevic_sample.jpg",
  );
});

test("stats keep both lists to the chosen countries", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  await page.getByText("From any country").click();
  await page.getByRole("checkbox", { name: "Serbia" }).check();
  await page.getByRole("button", { name: "Show stats" }).click();
  await expect(page).toHaveURL(/country=RS/);
  const main = page.getByRole("main");
  const songs = section(page, "Most played songs");
  await expect(songs.getByRole("link", { name: "Кукавица" })).toBeVisible();
  await expect(songs.getByRole("link", { name: "Ne lomite mi bagrenje" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Texas Sun" })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Queen" })).toHaveCount(0);
  await page.getByText("Only from Serbia").click();
  await page.getByRole("link", { name: "Clear countries" }).click();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(main.getByRole("link", { name: "Queen" }).first()).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Serbia" })).not.toBeChecked();
});

test("a show's overview keeps its top lists to the chosen countries", async ({ page }) => {
  await page.goto("/shows/sample-show");
  const songs = section(page, "Most played songs");
  const artists = section(page, "Most played artists");
  await expect(artists.getByRole("link", { name: "Queen" })).toBeVisible();
  await page.getByText("From any country").click();
  await page.getByRole("checkbox", { name: "Serbia" }).check();
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByText("Only from Serbia")).toBeVisible();
  await expect(artists.getByRole("link", { name: "Queen" })).toHaveCount(0);
  await expect(artists.getByRole("link", { name: "Цеца" })).toBeVisible();
  await expect(songs.getByRole("link", { name: "Кукавица" })).toBeVisible();
});

test("search keeps its matches to the chosen countries", async ({ page }) => {
  await page.goto("/search?q=somebody+to+love");
  const songs = section(page, "Songs");
  await expect(songs.getByRole("link", { name: "Somebody To Love" })).toHaveCount(3);
  await page.getByText("From any country").click();
  await page.getByRole("checkbox", { name: "United Kingdom" }).check();
  await page.getByRole("radio", { name: "All but these countries" }).check();
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL(/q=somebody\+to\+love/);
  await expect(page.getByText("From anywhere but United Kingdom")).toBeVisible();
  await expect(songs.getByRole("link", { name: "Somebody To Love" })).toHaveCount(1);
  await expect(songs.getByRole("link", { name: "Aretha Franklin" })).toBeVisible();
});
