/** Opens every page in the live site's sitemaps once and reports those that fail.
 *
 * Run with Node alone, no install: `node scripts/check-pages.ts https://example.org`. */

const AT_ONCE = 4;
const TIMEOUT_MS = 30_000;
const RETRY_AFTER_MS = 2_000;

/** React's instruction to render a part again in the browser after it failed on the server;
 * a page streams its 200 status before such a part fails. */
const FAILED_PART = "$RX(";
/** Next's marker for a page that turned out missing after its status was sent. */
const MISSING_PAGE = "NEXT_HTTP_ERROR_FALLBACK";

export interface Fetched {
  status: number;
  body: string;
}

export type FetchPage = (url: string) => Promise<Fetched>;

export interface Failure {
  url: string;
  problem: string;
}

export function sitemapsIn(robots: string): string[] {
  return robots.split("\n").flatMap((line) => {
    const match = /^\s*sitemap:\s*(\S+)/i.exec(line);
    return match?.[1] ? [match[1]] : [];
  });
}

export function pagesIn(sitemap: string): string[] {
  return [...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].flatMap((match) =>
    match[1] ? [decodeXml(match[1])] : [],
  );
}

function decodeXml(text: string): string {
  return text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

export function problemOf(page: Fetched): string | undefined {
  if (page.status < 200 || page.status >= 300) return `status ${page.status}`;
  if (page.body.includes(MISSING_PAGE)) return "not found after streaming began";
  if (page.body.includes(FAILED_PART)) return "a part failed on the server";
  return undefined;
}

/** Each page once, and again once after a pause if it failed, as a cold render can time out. */
export async function checkPages(
  urls: string[],
  fetchPage: FetchPage,
  { atOnce = AT_ONCE, retryAfterMs = RETRY_AFTER_MS } = {},
): Promise<Failure[]> {
  const failures: Failure[] = [];
  let next = 0;
  const worker = async () => {
    for (let index = next++; index < urls.length; index = next++) {
      const url = urls[index] as string;
      const first = await problemAt(url, fetchPage);
      if (first === undefined) continue;
      await pause(retryAfterMs);
      const again = await problemAt(url, fetchPage);
      if (again !== undefined) failures.push({ url, problem: again });
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, urls.length) }, worker));
  return failures.sort((a, b) => a.url.localeCompare(b.url));
}

async function problemAt(url: string, fetchPage: FetchPage): Promise<string | undefined> {
  try {
    return problemOf(await fetchPage(url));
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Pages on another site mean the sitemap was built with the wrong address. */
export function elsewhere(urls: string[], site: URL): string[] {
  return urls.filter((url) => new URL(url).origin !== site.origin);
}

const fetchLive: FetchPage = async (url) => {
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "page-check" },
  });
  return { status: response.status, body: await response.text() };
};

async function textAt(url: string): Promise<string> {
  const page = await fetchLive(url);
  if (page.status !== 200) throw new Error(`${url} answered ${page.status}`);
  return page.body;
}

async function main(address: string | undefined): Promise<number> {
  if (!address) {
    console.error("Give the site's address, e.g. node scripts/check-pages.ts https://example.org");
    return 2;
  }
  const site = new URL(address);
  const sitemaps = sitemapsIn(await textAt(new URL("/robots.txt", site).href));
  if (sitemaps.length === 0) {
    console.error("robots.txt lists no sitemap: is SITE_URL set for the build?");
    return 1;
  }
  const urls = (await Promise.all(sitemaps.map(async (url) => pagesIn(await textAt(url))))).flat();
  const foreign = elsewhere(urls, site);
  if (foreign.length > 0) {
    console.error(`${foreign.length} sitemap pages are not on ${site.origin}, e.g. ${foreign[0]}`);
    return 1;
  }
  console.log(`Checking ${urls.length} pages from ${sitemaps.length} sitemaps.`);
  const failures = await checkPages(urls, fetchLive);
  for (const failure of failures) console.error(`${failure.url}: ${failure.problem}`);
  console.log(`${urls.length - failures.length} of ${urls.length} pages are fine.`);
  return failures.length > 0 ? 1 : 0;
}

if (import.meta.main) process.exitCode = await main(process.argv[2]);
