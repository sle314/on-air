import { expect, type Page, test } from "@playwright/test";

const meta = (page: Page, attribute: "name" | "property", key: string) =>
  page.locator(`meta[${attribute}="${key}"]`).getAttribute("content");

const structuredData = async (page: Page) =>
  JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");

test("an artist page describes the artist, with its photo, for search and sharing", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/artists");
  await page.getByRole("main").getByRole("link", { name: "Đorđe Balašević" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Đorđe Balašević");
  expect(await meta(page, "name", "description")).toMatch(
    /^Đorđe Balašević on the radio: 1 play of 1 song in 1 episode, last on .+\. Most played: Ne lomite mi bagrenje\.$/,
  );
  expect(await meta(page, "property", "og:image")).toBe(
    "https://upload.wikimedia.org/sample/400px-balasevic.jpg",
  );
  expect(await meta(page, "property", "og:title")).toBe("Đorđe Balašević");
  expect(await structuredData(page)).toMatchObject({
    "@type": "MusicGroup",
    name: "Đorđe Balašević",
    track: [{ "@type": "MusicRecording", name: "Ne lomite mi bagrenje" }],
  });
});

test("a song page describes the song, with its cover, for search and sharing", async ({ page }) => {
  await page.goto("/shows/sample-show/songs");
  await page.getByRole("main").getByRole("link", { name: "Texas Sun" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Texas Sun");
  expect(await meta(page, "name", "description")).toMatch(
    /^Texas Sun by Khruangbin & Leon Bridges: played 2 times in 1 episode, last on .+\. First released in 2019\.$/,
  );
  expect(await meta(page, "property", "og:image")).toMatch(/^https:/);
  expect(await meta(page, "name", "twitter:card")).toBe("summary");
  expect(await structuredData(page)).toMatchObject({
    "@type": "MusicRecording",
    name: "Texas Sun",
    datePublished: "2019-02-12",
    byArtist: [{ name: "Khruangbin" }, { name: "Leon Bridges" }],
  });
});

test("robots keep crawlers out of search results and the API", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /search");
  expect(robots).toContain("Disallow: /api/");
});

test("pages are sent with headers that keep browsers from guessing or framing them", async ({
  request,
}) => {
  const response = await request.get("/");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
  expect(response.headers()["x-powered-by"]).toBeUndefined();
});

test("the sitemap is split by kind of page", async ({ request }) => {
  const response = await request.get("/sitemap/pages-0.xml");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("xml");
  expect((await request.get("/sitemap/nothing-0.xml")).status()).toBe(404);
});
