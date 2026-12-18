import { describe, expect, it } from "vitest";
import { checkPages, elsewhere, type Fetched, pagesIn, problemOf, sitemapsIn } from "./check-pages";

const FINE: Fetched = { status: 200, body: "<html><main>Songs</main></html>" };

describe("sitemapsIn", () => {
  it("reads every sitemap line of robots.txt", () => {
    const robots =
      "User-Agent: *\nAllow: /\nSitemap: https://a.org/sitemap/pages-0.xml\nsitemap: https://a.org/sitemap/songs-0.xml\n";
    expect(sitemapsIn(robots)).toEqual([
      "https://a.org/sitemap/pages-0.xml",
      "https://a.org/sitemap/songs-0.xml",
    ]);
  });

  it("finds none when robots.txt lists none", () => {
    expect(sitemapsIn("User-Agent: *\nAllow: /\n")).toEqual([]);
  });
});

describe("pagesIn", () => {
  it("reads every address, decoding XML escapes", () => {
    const sitemap = `<?xml version="1.0"?><urlset>
      <url><loc>https://a.org/songs/rock-n-roll</loc></url>
      <url><loc> https://a.org/search?q=a&amp;b </loc></url>
    </urlset>`;
    expect(pagesIn(sitemap)).toEqual([
      "https://a.org/songs/rock-n-roll",
      "https://a.org/search?q=a&b",
    ]);
  });
});

describe("problemOf", () => {
  it("passes a page that rendered", () => {
    expect(problemOf(FINE)).toBeUndefined();
  });

  it.each([
    [{ status: 500, body: "" }, "status 500"],
    [{ status: 308, body: "" }, "status 308"],
    [
      { status: 200, body: '<template data-dgst="NEXT_HTTP_ERROR_FALLBACK;404">' },
      "not found after streaming began",
    ],
    [{ status: 200, body: '<script>$RX("B:0","1234")</script>' }, "a part failed on the server"],
  ])("reports %j", (page, problem) => {
    expect(problemOf(page)).toBe(problem);
  });
});

describe("checkPages", () => {
  it("reports only pages that fail twice, in address order", async () => {
    const calls: string[] = [];
    const failures = await checkPages(
      ["https://a.org/c", "https://a.org/b", "https://a.org/a"],
      async (url) => {
        calls.push(url);
        if (url.endsWith("/c")) return { status: 500, body: "" };
        if (url.endsWith("/b") && calls.filter((each) => each === url).length === 1) {
          throw new Error("timed out");
        }
        return FINE;
      },
      { atOnce: 2, retryAfterMs: 0 },
    );
    expect(failures).toEqual([{ url: "https://a.org/c", problem: "status 500" }]);
    expect(calls.filter((url) => url.endsWith("/a"))).toHaveLength(1);
  });

  it("reports a fetch that keeps throwing by its message", async () => {
    const failures = await checkPages(
      ["https://a.org/a"],
      async () => {
        throw new Error("timed out");
      },
      { retryAfterMs: 0 },
    );
    expect(failures).toEqual([{ url: "https://a.org/a", problem: "timed out" }]);
  });

  it("checks nothing when there are no pages", async () => {
    expect(await checkPages([], async () => FINE)).toEqual([]);
  });
});

describe("elsewhere", () => {
  it("finds pages on another site", () => {
    const site = new URL("https://a.org");
    expect(elsewhere(["https://a.org/x", "http://localhost:3000/y"], site)).toEqual([
      "http://localhost:3000/y",
    ]);
  });
});
