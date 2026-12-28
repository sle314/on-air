import { hydrated, section } from "./sections";
import { expect, test } from "./test";

test("rows open in place from an artist to its songs' episodes, and no further", async ({
  page,
}) => {
  await page.goto("/search?q=khruangbin");
  const artists = section(page, "Artists");
  await (await hydrated(artists.getByRole("button", { name: "What’s under Khruangbin" }))).click();
  const texasSun = artists.getByRole("button", { name: "What’s under Texas Sun" });
  await texasSun.click();
  await expect(texasSun).toHaveAttribute("aria-expanded", "true");
  const episode = artists.getByRole("link", { name: "Dec 5, 2025", exact: true });
  await expect(episode).toBeVisible();
  // An episode would list songs again, which are already shown above it.
  await expect(artists.getByRole("button", { name: "What’s under Dec 5, 2025" })).toHaveCount(0);

  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/children/")) requests.push(request.url());
  });
  await texasSun.click();
  await expect(texasSun).toHaveAttribute("aria-expanded", "false");
  await texasSun.click();
  await expect(episode).toBeVisible();
  expect(requests).toEqual([]);

  await episode.click();
  await expect(page).toHaveURL(/\/episodes\/\d+-2025-12-05$/);
});

test("rows opened on a show stay within that show", async ({ page }) => {
  await page.goto("/shows/sample-show/artists");
  const children: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/children/")) children.push(request.url());
  });
  await (
    await hydrated(page.getByRole("button", { name: "What’s under Aretha Franklin" }))
  ).click();
  await (
    await hydrated(page.getByRole("button", { name: "What’s under Somebody To Love" }))
  ).click();
  await expect(page.getByRole("link", { name: "Dec 5, 2025", exact: true })).toBeVisible();
  await expect(page.getByText("Not part of a show")).toHaveCount(0);
  expect(children).toHaveLength(2);
  expect(children.every((url) => /\?show=\d+$/.test(url))).toBe(true);
});

test("an episode not analysed has nothing to open; an incomplete one says so, linking the gaps", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/episodes");
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows.filter({ hasText: "Jan 16, 2026" }).getByRole("button")).toHaveCount(0);
  await (await hydrated(page.getByRole("button", { name: "What’s under Jan 9, 2026" }))).click();
  await expect(page.getByText("Possibly incomplete: some songs may be missing.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Кукавица" })).toBeVisible();
  await expect(page.getByRole("button", { name: "What’s under Кукавица" })).toHaveCount(0);

  await page.getByRole("link", { name: "Jan 9, 2026", exact: true }).first().click();
  await page.getByRole("link", { name: "All possibly incomplete episodes" }).click();
  await expect(page.getByRole("heading", { name: "Possibly incomplete episodes" })).toBeVisible();
  await expect(page.getByText("Not checked at 9:00, 33:00, 34:00")).toBeVisible();
});

test("a row that fails to load offers to try again from the keyboard", async ({ page }) => {
  let fail = true;
  await page.route("**/api/children/**", (route) =>
    fail ? route.fulfill({ status: 500 }) : route.continue(),
  );
  await page.goto("/shows/sample-show");
  const top = section(page, "Most played songs");
  const disclosure = top.getByRole("button", { name: "What’s under Red Right Hand" });
  await disclosure.focus();
  await page.keyboard.press("Enter");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  fail = false;
  await page.keyboard.press("Enter");
  await expect(top.getByRole("link", { name: "Nov 7, 2025", exact: true })).toBeVisible();
  await expect(disclosure).toBeFocused();
});

test("a row left while loading shows its rows on coming back", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/children/**", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/shows/sample-show");
  const top = section(page, "Most played songs");
  await (await hydrated(top.getByRole("button", { name: "What’s under Red Right Hand" }))).click();
  await expect(top.locator('[aria-busy="true"]')).toBeVisible();
  await page
    .getByRole("navigation", { name: "Show sections" })
    .getByRole("link", { name: "Highlights" })
    .click();
  await expect(page).toHaveURL(/\/highlights$/);
  release();
  await page.goBack();
  await expect(top.getByRole("link", { name: "Nov 7, 2025", exact: true })).toBeVisible();
});

test("rows opened on most played close when the filters change", async ({ page }) => {
  await page.goto("/shows/sample-show/highlights/played?from=2025-12-01");
  const artists = section(page, "Most played artists");
  const khruangbin = artists.getByRole("button", { name: "What’s under Khruangbin" });
  await khruangbin.click();
  await expect(khruangbin).toHaveAttribute("aria-expanded", "true");
  await page
    .getByRole("list", { name: "Filters in use" })
    .getByRole("link", { name: "Remove From Dec 1, 2025" })
    .click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played$/);
  await expect(khruangbin).toHaveAttribute("aria-expanded", "false");
});
