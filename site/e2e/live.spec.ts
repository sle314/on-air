import { section } from "./sections";
import { expect, test } from "./test";

const LIVE = "/artists/the-sample-band/live";

test("a band's concerts list newest first, saying which have unknown songs", async ({ page }) => {
  await page.goto(LIVE);
  await expect(
    page.getByRole("heading", { level: 1, name: "The Sample Band: concerts" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "2 concerts · 1 with a known setlist · 3 songs · played from Apr 11, 2025 to Apr 12, 2025",
    ),
  ).toBeVisible();
  const links = page.locator("main").getByRole("link", { name: /^Apr 1[12], 2025$/ });
  await expect(links).toHaveText(["Apr 12, 2025", "Apr 11, 2025"]);
  await expect(page.getByText("Setlist unknown")).toHaveCount(1);
});

test("a concert lists its songs by set, marking tape and covers, linking pages that exist", async ({
  page,
}) => {
  await page.goto(LIVE);
  await page.getByRole("link", { name: "Apr 12, 2025" }).click();
  await expect(page).toHaveURL(/\/live\/\d+-2025-04-12-sampletown$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "The Sample Band at Sample Hall" }),
  ).toBeVisible();
  const songs = section(page, "Songs played");
  await expect(songs.getByText("Sample Intro")).toBeVisible();
  await expect(songs.getByRole("link", { name: "Sample Intro" })).toHaveCount(0);
  await expect(songs.getByText("Tape")).toBeVisible();
  await expect(songs.getByText("Unknown song")).toBeVisible();
  await expect(songs.getByRole("heading", { name: "Encore" })).toBeVisible();
  // The cover joined the radio's recording, which has a page; the band's own songs have none yet.
  await expect(songs.getByRole("link", { name: "Queen" })).toBeVisible();
  await expect(songs.getByRole("link", { name: "Sample Original" })).toHaveCount(0);
  await songs.getByRole("link", { name: "Somebody to Love" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Somebody To Love" })).toBeVisible();
});

test("a concert's other addresses lead to its own, and its pages stay out of search engines", async ({
  page,
  request,
}) => {
  await page.goto(LIVE);
  const own = await page.getByRole("link", { name: "Apr 12, 2025" }).getAttribute("href");
  const id = own?.match(/\/live\/(\d+)-/)?.[1];
  if (!own || !id) throw new Error("the concert has no link");
  await page.goto(`${LIVE}/${id}`);
  await expect(page).toHaveURL(new RegExp(`${own}$`));
  for (const path of [LIVE, own]) {
    const html = await (await request.get(path)).text();
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
  }
});

test("an artist without concerts has no concerts page, nor a link to one", async ({ page }) => {
  for (const path of ["/artists/queen/live", `${LIVE}/0-x`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
  await page.goto("/artists/queen");
  await expect(page.getByRole("link", { name: "See concerts" })).toHaveCount(0);
});
