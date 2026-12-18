import { expect, test } from "@playwright/test";
import { section } from "./sections";

const PIXEL =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

test("the home page lists shows and opens one", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Sample Show/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Show" })).toBeVisible();
  await expect(page.getByText("5 of 6 episodes analysed · 1 incomplete")).toBeVisible();
  await expect(page.getByRole("link", { name: "Red Right Hand" })).toBeVisible();
  const artists = section(page, "Most played artists");
  await expect(artists.getByRole("link", { name: "Leon Bridges" })).toBeVisible();
});

test("a show with nothing listed yet says so", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("link")).toHaveText([/Empty Show/, /Sample Show/]);
  await page.getByRole("link", { name: /Empty Show/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Empty Show" })).toBeVisible();
  await expect(page).toHaveURL(/\/shows\/empty-show$/);
  await expect(
    page.getByRole("paragraph").filter({ hasText: /^0 of 0 episodes analysed$/ }),
  ).toBeVisible();
  await expect(page.getByText("No episode of this show has been analysed yet.")).toBeVisible();
  await expect(page.getByText("No episodes listed yet.")).toBeVisible();
});

test("song rows show their artwork and link each credited artist", async ({ page }) => {
  // The fixtures' cover addresses are made up; serve one so the image stays on the page.
  await page.route("https://is1-ssl.mzstatic.com/**", (route) =>
    route.fulfill({ contentType: "image/png", body: Buffer.from(PIXEL, "base64") }),
  );
  await page.goto("/shows/sample-show");
  const songs = section(page, "Most played songs");
  const texasSun = songs.getByRole("listitem").filter({ hasText: "Texas Sun" });
  await expect(texasSun.locator("img")).toHaveAttribute("src", /sample\/kb\/400x400cc\.jpg$/);
  await texasSun.getByRole("link", { name: "Khruangbin" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Khruangbin" })).toBeVisible();
});

test("an unknown show is not found", async ({ page }) => {
  await page.goto("/shows/missing");
  await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  // Streamed pages have already sent 200, so the page itself keeps search engines away.
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
});

test("the theme toggle cycles system, light and dark", async ({ page }) => {
  // A dark system, so choosing light has something to undo.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const html = page.locator("html");
  const toggle = page.getByRole("button", { name: /Change theme/ });
  await expect(toggle).toHaveAccessibleName("Change theme: System theme");
  await expect(html).toHaveClass(/dark/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Change theme: Light theme");
  await expect(html).not.toHaveClass(/dark/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Change theme: Dark theme");
  await expect(html).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(html).toHaveClass(/dark/);
});

test("an episode lists its songs and marks missing clips", async ({ page }) => {
  await page.goto("/shows/sample-show");
  await page.getByRole("link", { name: "All episodes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Show" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Episodes", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.getByRole("link", { name: "Jan 9, 2026", exact: true }).click();
  await expect(page.getByText("Possibly incomplete: some songs may be missing.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Кукавица" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^What’s under/ })).toHaveCount(0);
});

test("an episode not analysed says so", async ({ page }) => {
  await page.goto("/shows/sample-show/episodes");
  await page.getByRole("link", { name: "Jan 16, 2026", exact: true }).click();
  await expect(page.getByText("has not been analysed yet")).toBeVisible();
});

test("an episode opens under its own address only", async ({ page }) => {
  await page.goto("/shows/sample-show/episodes");
  const own = await page.locator('main a[href$="-2025-11-07"]').first().getAttribute("href");
  if (!own) throw new Error("the episode has no link");
  const id = own.replace(/^\/episodes\/(\d+)-.*$/, "$1");
  for (const other of [`/episodes/${id}`, `/episodes/${id}-2025-11-08`, `${own}-x`]) {
    await page.goto(other);
    await expect(page).toHaveURL(new RegExp(`${own}$`));
    await expect(
      page.getByRole("heading", { level: 1, name: "Sample Show - 07112025" }),
    ).toBeVisible();
  }
  const response = await page.goto(own);
  expect(response?.request().redirectedFrom()).toBeNull();
  await expect(page).toHaveURL(new RegExp(`${own}$`));
});

test("the episodes tab lists episodes newest or oldest first, each with a listen link", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/episodes");
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveCount(6);
  await expect(rows.first()).toContainText("Feb 13, 2026");
  const pending = rows.filter({ hasText: "Jan 16, 2026" });
  await expect(pending).toContainText("Not analysed yet");
  await expect(rows.filter({ hasText: "Jan 9, 2026" })).toContainText("Incomplete");
  const listen = page.getByRole("link", { name: "Listen to Feb 13, 2026 on Mixcloud" });
  await expect(listen).toHaveAttribute("href", "https://www.mixcloud.com/sample/13022026/");
  await expect(listen).toHaveAttribute("target", "_blank");
  await expect(listen).toHaveAttribute("rel", "noopener noreferrer");

  await page.getByRole("link", { name: "Oldest first" }).click();
  await expect(page).toHaveURL(/\?sort=oldest$/);
  await expect(rows.first()).toContainText("Nov 7, 2025");
});
