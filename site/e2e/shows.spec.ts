import { section, serveImages } from "./sections";
import { expect, test } from "./test";

test("the radio page lists shows, and opens each with its episodes", async ({ page }) => {
  await page.goto("/shows");
  await expect(page.locator("main a:not(nav a)")).toHaveText([/Empty Show/, /Sample Show/]);
  await page.getByRole("link", { name: /Empty Show/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Empty Show" })).toBeVisible();
  await expect(page).toHaveURL(/\/shows\/empty-show$/);
  await expect(
    page.getByRole("paragraph").filter({ hasText: /^0 of 0 episodes analysed$/ }),
  ).toBeVisible();
  await expect(page.getByText("No episode of this show has been analysed yet.")).toBeVisible();
  await expect(page.getByText("No episodes listed yet.")).toBeVisible();

  await page.goBack();
  await page.getByRole("link", { name: /Sample Show/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Show" })).toBeVisible();
  await expect(page.getByText("5 of 6 episodes analysed · 1 incomplete")).toBeVisible();
  await expect(page.getByRole("link", { name: "Red Right Hand" })).toBeVisible();
  const artists = section(page, "Most played artists");
  await expect(artists.getByRole("link", { name: "Leon Bridges" })).toBeVisible();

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

test("song rows show their single's cover and link each credited artist", async ({ page }) => {
  await serveImages(page, "https://coverartarchive.org/**");
  await page.goto("/shows/sample-show");
  const songs = section(page, "Most played songs");
  const texasSun = songs.getByRole("listitem").filter({ hasText: "Texas Sun" });
  await expect(texasSun.locator("img")).toHaveAttribute(
    "src",
    "https://coverartarchive.org/release/sample/1-500.jpg",
  );
  await texasSun.getByRole("link", { name: "Khruangbin" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Khruangbin" })).toBeVisible();
});

test("the theme button switches to the next theme, and its menu to any", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const html = page.locator("html");
  const toggle = page.getByRole("button", { name: /^Theme:/ });
  await expect(toggle).toHaveAccessibleName("Theme: Colorful. Switch to System");
  await expect(html).toHaveClass(/colorful/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Theme: System. Switch to Light");
  await expect(html).toHaveClass(/dark/);
  await expect(html).not.toHaveClass(/colorful/);
  // The system theme is a choice of its own, kept over the colorful default.
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(html).not.toHaveClass(/dark|colorful/);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName("Theme: Light. Switch to Dark");
  await toggle.click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Choose a theme" }).click();
  await page.getByRole("menuitemradio", { name: "Colorful" }).click();
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(toggle).toHaveAccessibleName("Theme: Colorful. Switch to System");
  // Colorful is dark underneath, on a light system too, from before the first paint.
  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await expect(html).toHaveClass(/colorful/);
});

test("the episodes tab lists episodes either way round, each under its own address only", async ({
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
  const own = await page.locator('main a[href$="-2025-11-07"]').first().getAttribute("href");
  if (!own) throw new Error("the episode has no link");

  await page.getByRole("link", { name: "Jan 16, 2026", exact: true }).click();
  await expect(page.getByText("has not been analysed yet")).toBeVisible();

  const id = own.replace(/^\/episodes\/(\d+)-.*$/, "$1");
  const others = [`/episodes/${id}`, `/episodes/${id}-2025-11-08`, `${own}-x`];
  for (const other of others) {
    await page.goto(other);
    await expect(page).toHaveURL(new RegExp(`${own}$`));
    await expect(
      page.getByRole("heading", { level: 1, name: "Sample Show - 07112025" }),
    ).toBeVisible();
    const redirect = await page.request.get(other, { maxRedirects: 0 });
    expect(redirect.status()).toBe(308);
    expect(redirect.headers().location).toMatch(new RegExp(`${own}$`));
  }
  const response = await page.goto(own);
  expect(response?.request().redirectedFrom()).toBeNull();
  await expect(page).toHaveURL(new RegExp(`${own}$`));
});
