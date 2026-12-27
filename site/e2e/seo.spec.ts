import type { APIRequestContext, Page } from "@playwright/test";
import { serveImages } from "./sections";
import { expect, test } from "./test";

const meta = (page: Page, attribute: "name" | "property", key: string) =>
  page.locator(`meta[${attribute}="${key}"]`).getAttribute("content");

/** A share tag as served, which is what link previews read: a browser keeps the layout's
 * picture beside the page's own once it has navigated. */
const shared = async (request: APIRequestContext, path: string, key: string) => {
  const html = await (await request.get(path)).text();
  const tags = [
    ...html.matchAll(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`, "g")),
  ];
  return tags.map((tag) => tag[1]);
};

const structuredData = async (page: Page) =>
  JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");

test("an artist page describes the artist, with a drawn preview, for search and sharing", async ({
  page,
  request,
}) => {
  await page.goto("/shows/sample-show/artists");
  await page.getByRole("main").getByRole("link", { name: "Đorđe Balašević" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Đorđe Balašević");
  expect(await meta(page, "name", "description")).toMatch(
    /^Đorđe Balašević on the radio: 1 play of 1 song in 1 episode, last on .+\. Most played: Ne lomite mi bagrenje\.$/,
  );
  expect(await shared(request, page.url(), "og:image")).toEqual([
    expect.stringMatching(/\/artists\/[^/]+\/opengraph-image/),
  ]);
  expect(await meta(page, "property", "og:title")).toBe("Đorđe Balašević");
  expect(await structuredData(page)).toMatchObject({
    "@type": "MusicGroup",
    name: "Đorđe Balašević",
    track: [{ "@type": "MusicRecording", name: "Ne lomite mi bagrenje" }],
  });
});

test("a song page describes the song, with a drawn preview, for search and sharing", async ({
  page,
  request,
}) => {
  await page.goto("/shows/sample-show/songs");
  await page.getByRole("main").getByRole("link", { name: "Texas Sun" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Texas Sun");
  expect(await meta(page, "name", "description")).toMatch(
    /^Texas Sun by Khruangbin & Leon Bridges: played 2 times in 1 episode, last on .+\. First released in 2019\.$/,
  );
  expect(await shared(request, page.url(), "og:image")).toEqual([
    expect.stringMatching(/\/songs\/[^/]+\/opengraph-image/),
  ]);
  expect(await shared(request, page.url(), "twitter:card")).toEqual(["summary_large_image"]);
  expect(await structuredData(page)).toMatchObject({
    "@type": "MusicRecording",
    name: "Texas Sun",
    datePublished: "2019-02-12",
    byArtist: [{ name: "Khruangbin" }, { name: "Leon Bridges" }],
  });
});

test("the home page shares the site's picture, and a show's page and stats a drawn preview", async ({
  request,
}) => {
  const pictures = ["/share-image"];
  expect(await shared(request, "/", "og:image")).toEqual([expect.stringMatching(/\/share-image$/)]);
  for (const path of ["/stats", "/shows/sample-show"]) {
    const [image] = await shared(request, path, "og:image");
    expect(image).toMatch(/\/opengraph-image/);
    pictures.push(new URL(image ?? "", "http://site.test").pathname);
  }
  for (const path of ["/", "/stats", "/shows/sample-show"]) {
    expect(await shared(request, path, "twitter:card")).toEqual(["summary_large_image"]);
  }
  for (const path of pictures) {
    const picture = await request.get(path);
    expect(picture.status()).toBe(200);
    expect(picture.headers()["content-type"]).toBe("image/png");
  }
});

test("robots and sitemaps guide crawlers, and headers keep browsers from guessing or framing", async ({
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /search");
  expect(robots).toContain("Disallow: /api/");

  const sitemap = await request.get("/sitemap/pages-0.xml");
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()["content-type"]).toContain("xml");
  expect((await request.get("/sitemap/nothing-0.xml")).status()).toBe(404);

  const home = await request.get("/");
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  expect(home.headers()["x-frame-options"]).toBe("DENY");
  expect(home.headers()["content-security-policy"]).toContain("object-src 'none'");
  expect(home.headers()["x-powered-by"]).toBeUndefined();
});

test("pages load, artwork and lists opened in place included, within their security policy", async ({
  page,
}) => {
  const blocked: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) blocked.push(message.text());
  });
  // Served here, never fetched, yet still checked against the policy as images from elsewhere.
  await serveImages(page, "https://**");
  await page.goto("/shows/sample-show");
  await expect(page.locator('img[src^="https://"]').first()).toBeVisible();
  await page.goto("/shows/sample-show/highlights");
  await page.getByRole("button", { name: "in 2 episodes" }).first().click();
  await expect(page.getByRole("dialog").getByRole("listitem").first()).toBeVisible();
  expect(blocked).toEqual([]);
});
