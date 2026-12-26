import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { skipWithoutDatabase } from "@/testing/db";
import {
  type Lookup,
  notLoaded,
  sampleEpisodeIds,
  sampleGuestMixId,
  sampleShowId,
} from "@/testing/sample";

/** The site as loaded with `SITE_URL` set to `siteUrl`, which is read as the site loads. */
async function siteAt(siteUrl: string) {
  vi.stubEnv("SITE_URL", siteUrl);
  vi.resetModules();
  const { default: sitemap, generateSitemaps } = await import("@/app/sitemap");
  const { default: robots } = await import("@/app/robots");
  return { sitemap, generateSitemaps, robots };
}

/** Every address of every part of the sitemap. */
async function sitemapFor(siteUrl: string) {
  const { sitemap, generateSitemaps } = await siteAt(siteUrl);
  const parts = await generateSitemaps();
  const entries = await Promise.all(parts.map(({ id }) => sitemap({ id: Promise.resolve(id) })));
  return entries.flat().map((entry) => entry.url);
}

describe.skipIf(skipWithoutDatabase)("sitemap", () => {
  let episodeId: Lookup<number> = notLoaded();
  let guestMix = 0;

  beforeAll(async () => {
    episodeId = await sampleEpisodeIds(await sampleShowId());
    guestMix = await sampleGuestMixId();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lists every page by its full address, non-Latin slugs percent-encoded", async () => {
    const site = "https://radio.example";
    const episodes = [
      "2025-11-07",
      "2025-12-05",
      "2026-01-09",
      "2026-01-16",
      "2026-02-06",
      "2026-02-13",
    ].map((day) => `${site}/episodes/${episodeId(day)}-${day}`);
    const urls = await sitemapFor(`${site}/`);
    const concerts = urls.filter((url) => url.includes("/live/"));
    expect(concerts.map((url) => url.replace(/\/live\/\d+-/, "/live/"))).toEqual([
      `${site}/artists/nick-cave-the-bad-seeds/live/2025-10-01-sampletown`,
      `${site}/artists/the-sample-band/live/2025-04-12-sampletown`,
      `${site}/artists/the-sample-band/live/2025-04-11-sampletown`,
      `${site}/artists/the-sample-band/live/2024-06-01-elsewhere`,
    ]);
    expect(urls.filter((url) => !concerts.includes(url)).toSorted()).toEqual(
      [
        `${site}/`,
        `${site}/live`,
        `${site}/shows`,
        `${site}/stats`,
        `${site}/stats/live`,
        `${site}/shows/empty-show`,
        `${site}/shows/sample-show`,
        ...episodes,
        `${site}/episodes/${guestMix}-2026-01-20`,
        `${site}/songs/aretha-franklin-somebody-to-love`,
        `${site}/songs/djordje-balasevic-ne-lomite-mi-bagrenje`,
        `${site}/songs/khruangbin-leon-bridges-texas-sun`,
        `${site}/songs/me-and-giuliani-down-by-the-school-yard`,
        `${site}/songs/nick-cave-the-bad-seeds-red-right-hand`,
        `${site}/songs/queen-crown-jewels`,
        `${site}/songs/queen-somebody-to-love`,
        `${site}/songs/queen-somebody-to-love-live`,
        `${site}/songs/nick-cave-the-bad-seeds-sample-ballad`,
        `${site}/songs/the-sample-band-sample-closer`,
        `${site}/songs/the-sample-band-sample-original`,
        `${site}/songs/the-sample-band-sample-rarity`,
        `${site}/songs/%D1%86%D0%B5%D1%86%D0%B0-%D0%BA%D1%83%D0%BA%D0%B0%D0%B2%D0%B8%D1%86%D0%B0`,
        `${site}/songs/%D1%86%D0%B5%D1%86%D0%B0-%D0%BA%D1%83%D0%BA%D0%B0%D0%B2%D0%B8%D1%86%D0%B0-2`,
        `${site}/artists/aretha-franklin`,
        `${site}/artists/artist`,
        `${site}/artists/djordje-balasevic`,
        `${site}/artists/khruangbin`,
        `${site}/artists/leon-bridges`,
        `${site}/artists/queen`,
        `${site}/artists/queen-2`,
        `${site}/artists/nick-cave-the-bad-seeds`,
        `${site}/artists/the-sample-band`,
        `${site}/artists/%D1%86%D0%B5%D1%86%D0%B0`,
      ].toSorted(),
    );
  });

  it("splits by kind of page, and robots.txt names every part", async () => {
    const { sitemap, generateSitemaps, robots } = await siteAt("https://radio.example");
    const ids = ["pages-0", "episodes-0", "songs-0", "artists-0", "concerts-0"];
    expect(await generateSitemaps()).toEqual(ids.map((id) => ({ id })));
    expect((await robots()).sitemap).toEqual(
      ids.map((id) => `https://radio.example/sitemap/${id}.xml`),
    );
    const shows = await sitemap({ id: Promise.resolve("pages-0") });
    expect(shows.map((entry) => entry.url)).toContain("https://radio.example/shows/sample-show");
    expect(await sitemap({ id: Promise.resolve("songs-1") })).toEqual([]);
    expect(await sitemap({ id: Promise.resolve("junk-0") })).toEqual([]);
  });

  it("is empty until the site knows its own address", async () => {
    expect(await sitemapFor("")).toEqual([]);
    expect((await (await siteAt("")).robots()).sitemap).toBeUndefined();
  });
});
