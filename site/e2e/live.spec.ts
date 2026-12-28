import { clickAndSave } from "./saves";
import { filterCountries, hydrated, section } from "./sections";
import { signInAs } from "./sign-in";
import { expect, test } from "./test";

const BAND = "/artists/the-sample-band";
const CONCERTS = `${BAND}/concerts`;
const BOTH = "/artists/nick-cave-the-bad-seeds";

test("a band opens on an overview of its most played songs and latest concerts", async ({
  page,
}) => {
  await page.goto(BAND);
  const tabs = page.getByRole("navigation", { name: "Artist pages" });
  await expect(tabs.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const songs = section(page, "Most played live");
  await expect(songs.getByRole("link", { name: "Sample Original" })).toBeVisible();
  const concerts = section(page, "Latest concerts");
  await expect(concerts.getByRole("link", { name: "Apr 12, 2025" })).toBeVisible();
  await concerts.getByRole("link", { name: "All concerts" }).click();
  await expect(page).toHaveURL(new RegExp(`${CONCERTS}$`));
  await expect(tabs.getByRole("link", { name: "Concerts" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The Sample Band");
});

test("a band seen only live has a page of its concerts, each opening to its songs", async ({
  page,
}) => {
  await page.goto(`${CONCERTS}?setlist=all`);
  await expect(page.getByRole("heading", { level: 1, name: "The Sample Band" })).toBeVisible();
  await expect(
    page.getByText(
      "3 concerts · 2 with a known setlist · 4 songs · played from Jun 1, 2024 to Apr 12, 2025",
    ),
  ).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Artist pages" });
  await expect(tabs.getByRole("link")).toHaveText(["Overview", "Concerts", "Songs", "Highlights"]);
  const links = page.locator("main").getByRole("link", { name: /^Apr 1[12], 2025$/ });
  await expect(links).toHaveText(["Apr 12, 2025", "Apr 11, 2025"]);
  await expect(page.getByText("Setlist unknown")).toHaveCount(1);
  // Only a concert whose songs are known opens.
  await expect(page.getByRole("button", { name: "What’s under Apr 11, 2025" })).toHaveCount(0);
  await (await hydrated(page.getByRole("button", { name: "What’s under Apr 12, 2025" }))).click();
  await expect(page.getByText("Sample Closer")).toBeVisible();
  await expect(page.getByText("Encore")).toBeVisible();
  await expect(page.getByText("Tape")).toBeVisible();
});

test("a band's concerts keep to the countries asked for, and a tour picked keeps the dates", async ({
  page,
}) => {
  await page.goto(CONCERTS);
  const main = page.locator("main");
  await filterCountries(page, ["Slovenia"]);
  await expect(page).toHaveURL(/country=SI/);
  await expect(main.getByRole("link", { name: "Jun 1, 2024" })).toBeVisible();
  await expect(main.getByRole("link", { name: /^Apr 1[12], 2025$/ })).toHaveCount(0);

  await page.goto(`${CONCERTS}?from=2025-01-01`);
  await (await hydrated(page.getByLabel("Tour", { exact: true }))).selectOption({
    label: "Early Tour · 1 concert, 2024",
  });
  await expect(page).toHaveURL(/tour=\d+/);
  await expect(page).toHaveURL(/from=2025-01-01/);
  await expect(page.getByText("Nothing matches these filters.")).toBeVisible();
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("2025-01-01");
});

test("a band's concerts keep to the town picked, through dates and countries", async ({ page }) => {
  await page.goto(`${CONCERTS}?setlist=all`);
  const main = page.locator("main");
  const dates = main.getByRole("link", { name: /^\w{3} \d{1,2}, \d{4}$/ });
  await (await hydrated(page.getByLabel("Town", { exact: true }))).selectOption({
    label: "Sampletown, Croatia · 2 concerts",
  });
  await expect(page).toHaveURL(/city=\d+/);
  await expect(dates).toHaveText(["Apr 12, 2025", "Apr 11, 2025"]);
  await page.getByLabel("From", { exact: true }).fill("2025-04-12");
  await expect(page).toHaveURL(/from=2025-04-12/);
  await expect(page).toHaveURL(/city=\d+/);
  await expect(dates).toHaveText(["Apr 12, 2025"]);
  await filterCountries(page, ["Croatia"]);
  await expect(page).toHaveURL(/country=HR/);
  await expect(page).toHaveURL(/city=\d+/);
  await expect(dates).toHaveText(["Apr 12, 2025"]);
});

test("a second pick made while the first loads keeps both", async ({ page }) => {
  await page.goto(CONCERTS);
  const tour = await hydrated(page.getByLabel("Tour", { exact: true }));
  const town = page.getByLabel("Town", { exact: true });
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${CONCERTS}?**`, async (route) => {
    if (route.request().headers().rsc === "1") await held;
    await route.continue();
  });
  await tour.selectOption({ label: "Early Tour · 1 concert, 2024" });
  await town.selectOption({ label: "Sampletown, Croatia · 2 concerts" });
  const results = page.locator("main [aria-busy]", { has: page.getByText("Sort by") });
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(tour.locator("option:checked")).toHaveText("Early Tour · 1 concert, 2024");
  release();
  await expect(page).toHaveURL(/\?tour=\d+&city=\d+$/);
  await page.unroute(`**${CONCERTS}?**`);
  await expect(page.getByText("Nothing matches these filters.")).toBeVisible();
  await expect(town.locator("option:checked")).toHaveText("Sampletown, Croatia · 2 concerts");
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
});

test("a band's concerts hide those with no known setlist until asked, through the town and dates", async ({
  page,
}) => {
  await page.goto(CONCERTS);
  const main = page.locator("main");
  const dates = main.getByRole("link", { name: /^\w{3} \d{1,2}, \d{4}$/ });
  const showUnknown = page.getByRole("checkbox", { name: "Show concerts with no known setlist" });
  const town = await hydrated(page.getByLabel("Town", { exact: true }));
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${CONCERTS}?**`, async (route) => {
    if (route.request().headers().rsc === "1") await held;
    await route.continue();
  });
  await town.selectOption({ label: "Sampletown, Croatia · 2 concerts" });
  await showUnknown.check();
  await expect(showUnknown).toBeChecked();
  release();
  await expect(page).toHaveURL(/\?city=\d+&setlist=all$/);
  await page.unroute(`**${CONCERTS}?**`);
  await expect(dates).toHaveText(["Apr 12, 2025", "Apr 11, 2025"]);
  await page.getByLabel("From", { exact: true }).fill("2025-01-01");
  await expect(page).toHaveURL(/from=2025-01-01/);
  await expect(page).toHaveURL(/city=\d+/);
  await expect(page).toHaveURL(/setlist=all/);
  await filterCountries(page, ["Croatia"]);
  await expect(page).toHaveURL(/country=HR/);
  await expect(page).toHaveURL(/setlist=all/);
  await expect(dates).toHaveText(["Apr 12, 2025", "Apr 11, 2025"]);
  await showUnknown.uncheck();
  await expect(page).not.toHaveURL(/setlist=/);
  await expect(dates).toHaveText(["Apr 12, 2025"]);
});

test("every concert hides those with no known setlist until asked, with the band picked", async ({
  page,
}) => {
  await page.goto("/live");
  const concerts = section(page, "Concerts");
  await (await hydrated(page.getByLabel("Band", { exact: true }))).selectOption({
    label: "The Sample Band",
  });
  await expect(page).toHaveURL(/\?band=\d+$/);
  await expect(concerts.getByText("Setlist unknown")).toHaveCount(0);
  await expect(concerts.getByRole("link", { name: "Apr 11, 2025" })).toHaveCount(0);
  await expect(concerts.getByRole("link", { name: "Apr 12, 2025" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Show concerts with no known setlist" }).check();
  await expect(page).toHaveURL(/\?band=\d+&setlist=all$/);
  await expect(concerts.getByRole("link", { name: "Apr 11, 2025" })).toBeVisible();
  await page.getByLabel("Band", { exact: true }).selectOption({ label: "Every band" });
  await expect(page).toHaveURL(/\?setlist=all$/);
  await expect(concerts.getByRole("link", { name: /· Nick Cave & The Bad Seeds$/ })).toHaveCount(1);
  await expect(concerts.getByRole("link", { name: /· The Sample Band$/ })).toHaveCount(3);
});

test("every concert keeps to the dates asked for", async ({ page }) => {
  await page.goto("/live?from=2025-06-01");
  const concerts = section(page, "Concerts");
  await expect(concerts.getByRole("link", { name: /· Nick Cave & The Bad Seeds$/ })).toHaveCount(1);
  await expect(concerts.getByRole("link", { name: /· The Sample Band$/ })).toHaveCount(0);
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("2025-06-01");
});

test("a band's concerts and songs keep to the tour picked, through sorting and opening", async ({
  page,
}) => {
  await page.goto(CONCERTS);
  const main = page.locator("main");
  await page.getByLabel("Tour").selectOption({ label: "Early Tour · 1 concert, 2024" });
  await expect(page).toHaveURL(/\?tour=\d+$/);
  await expect(main.getByRole("link", { name: "Jun 1, 2024" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Apr 12, 2025" })).toHaveCount(0);
  await main.getByRole("link", { name: "Oldest first" }).click();
  await expect(page).toHaveURL(/sort=oldest&tour=\d+$/);
  await expect(main.getByRole("link", { name: "Apr 12, 2025" })).toHaveCount(0);
  await page.getByLabel("Tour").selectOption({ label: "Every tour" });
  await expect(main.getByRole("link", { name: "Apr 12, 2025" })).toBeVisible();

  await page.goto(`${BAND}/songs`);
  await page.getByLabel("Tour").selectOption({ label: "Early Tour · 1 concert, 2024" });
  await expect(main.getByText("Sample Rarity")).toBeVisible();
  await expect(main.getByText("Sample Closer")).toHaveCount(0);
  await (
    await hydrated(page.getByRole("button", { name: "What’s under Sample Original" }))
  ).click();
  await expect(main.getByRole("link", { name: "Jun 1, 2024" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Apr 12, 2025" })).toHaveCount(0);
});

test("a band's highlights say how its concerts open and close, open the concerts they count, and keep to the tour picked", async ({
  page,
}) => {
  await page.goto(CONCERTS);
  const tabs = page.getByRole("navigation", { name: "Artist pages" });
  await tabs.getByRole("link", { name: "Highlights" }).click();
  await expect(page).toHaveURL(new RegExp(`${BAND}/highlights$`));
  const main = page.locator("main");
  const openers = section(page, "Openers");
  await expect(openers.getByRole("link", { name: "Sample Original" })).toBeVisible();
  await expect(openers.getByText("2 · 100%")).toBeVisible();
  await expect(section(page, "Encores").getByText("Sample Closer")).toBeVisible();
  await expect(section(page, "Covers").getByText("Queen")).toBeVisible();
  await expect(section(page, "Where they played").getByText("Croatia")).toBeVisible();
  await expect(section(page, "Albums live")).toContainText("3 of 4 · 75%");
  await expect(page.getByText("Counted from 3 concerts, 2 with a known setlist")).toBeVisible();
  await section(page, "Concerts per year")
    .getByRole("button", { name: /^2025:/ })
    .click();
  const year = page.getByRole("dialog", { name: "Concerts in 2025" });
  await expect(year.getByRole("listitem")).toHaveText([/^Apr 12, 2025/, /^Apr 11, 2025/]);
  await page.keyboard.press("Escape");
  await openers.getByRole("button", { name: "2 · 100%" }).click();
  const opened = page.getByRole("dialog", { name: "Concerts Sample Original opened" });
  await expect(opened.getByRole("listitem")).toHaveCount(2);
  await expect(opened.getByRole("link", { name: "Apr 12, 2025" })).toHaveAttribute(
    "href",
    new RegExp(`${BAND}/live/`),
  );
  await page.keyboard.press("Escape");
  // The concerts tab, kept hidden for Back, holds a Tour field too.
  const tour = page.getByLabel("Tour", { exact: true }).filter({ visible: true });
  await (await hydrated(tour)).selectOption({ label: "Early Tour · 1 concert, 2024" });
  await expect(page).toHaveURL(new RegExp(`${BAND}/highlights\\?tour=\\d+$`));
  await expect(section(page, "Openers").getByText("1 · 100%")).toBeVisible();
  await expect(section(page, "Albums live")).toContainText("2 of 4 · 50%");
  await expect(main.getByText("Sample Closer")).toHaveCount(0);
  await section(page, "Openers").getByRole("link", { name: "Sample Original" }).click();
  await expect(page).toHaveURL(/\/songs\/[^/?]+\?band=the-sample-band$/);
});

test("a band's songs tab lists what it played, each song opening to its concerts", async ({
  page,
}) => {
  await page.goto(CONCERTS);
  const tabs = page.getByRole("navigation", { name: "Artist pages" });
  await tabs.getByRole("link", { name: "Songs" }).click();
  await expect(page).toHaveURL(new RegExp(`${BAND}/songs$`));
  await expect(tabs.getByRole("link", { name: "Songs" })).toHaveAttribute("aria-current", "page");
  const main = page.locator("main");
  await expect(main.getByText("Sample Original")).toBeVisible();
  // Tapes and songs nobody named aren't counted.
  await expect(main.getByText("Sample Intro")).toHaveCount(0);
  await expect(main.getByText("Cover")).toHaveCount(1);
  await expect(main.getByRole("link", { name: "Queen" })).toBeVisible();
  await (
    await hydrated(page.getByRole("button", { name: "What’s under Sample Original" }))
  ).click();
  // Under a song its concerts don't open back to songs, as a radio song's episodes don't.
  await expect(page.getByRole("button", { name: "What’s under Apr 12, 2025" })).toHaveCount(0);
  await main.getByRole("link", { name: "Apr 12, 2025" }).click();
  await expect(page).toHaveURL(/\/live\/\d+-2025-04-12-sampletown$/);
});

test("a band's songs tab keeps to the album picked", async ({ page }) => {
  await page.goto(`${BAND}/songs`);
  const main = page.locator("main");
  await expect(main.getByText("Sample Closer")).toBeVisible();
  await page.getByLabel("Album").selectOption({ label: "Sample Debut · 2019" });
  await expect(page).toHaveURL(/album=\d+/);
  await expect(main.getByText("Sample Closer")).toHaveCount(0);
  await expect(main.getByText("Sample Rarity")).toBeVisible();
});

test("a concert lists its songs by set, marking tape and covers, linking pages that exist", async ({
  page,
}) => {
  await page.goto(CONCERTS);
  await page.getByRole("link", { name: "Apr 12, 2025" }).click();
  await expect(page).toHaveURL(/\/live\/\d+-2025-04-12-sampletown$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "The Sample Band at Sample Hall" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "The Sample Band" })).toHaveAttribute("href", BAND);
  const songs = section(page, "Songs played");
  await expect(songs.getByText("Sample Intro")).toBeVisible();
  await expect(songs.getByRole("link", { name: "Sample Intro" })).toHaveCount(0);
  await expect(songs.getByText("Tape")).toBeVisible();
  await expect(songs.getByText("Unknown song")).toBeVisible();
  await expect(songs.getByRole("heading", { name: "Encore" })).toBeVisible();
  await expect(songs.getByRole("link", { name: "Queen" })).toBeVisible();
  // Every counted song opens its page under the band.
  await songs.getByRole("link", { name: "Sample Original" }).click();
  await expect(page).toHaveURL(/\/songs\/[^/?]+\?band=the-sample-band$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sample Original" })).toBeVisible();
  await expect(page.getByText("opened 2 concerts")).toBeVisible();
  await expect(page.getByText("A cover of a song by")).toHaveCount(0);
  await expect(
    section(page, "Played at").getByRole("link", { name: "Apr 12, 2025" }),
  ).toBeVisible();
});

test("a song played only live has its own page, with the band's concerts, starred there", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.goto(CONCERTS);
  await page.getByRole("link", { name: "Apr 12, 2025" }).click();
  await section(page, "Songs played").getByRole("link", { name: "Sample Original" }).click();
  await expect(page).toHaveURL(/\/songs\/the-sample-band-sample-original\?band=the-sample-band$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sample Original" })).toBeVisible();
  await clickAndSave(page, page.locator("[data-favorite-star]:visible"));
  await expect(page.getByText("Not played on the radio yet")).toBeVisible();
  // With no cover, the song shows its band's logo, credited as its licence asks.
  await expect(page.getByRole("figure")).toContainText("Logo: Sample Designer, Public domain");
  await expect(
    section(page, "Played live").getByRole("link", { name: "The Sample Band" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-favorite-star]:visible")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("a cover's page names whose song it is and how the band played it", async ({ page }) => {
  await page.goto(CONCERTS);
  await page.getByRole("link", { name: "Apr 12, 2025" }).click();
  await section(page, "Songs played").getByRole("link", { name: "Somebody to Love" }).click();
  await expect(page).toHaveURL(/\/songs\/[^/?]+\?band=the-sample-band$/);
  await expect(page.getByRole("heading", { level: 1, name: "Somebody To Love" })).toBeVisible();
  const playedLive = section(page, "Played live");
  await expect(playedLive.getByText("A cover of a song by")).toBeVisible();
  await expect(playedLive.getByText(/^1 play/)).toBeVisible();
  await expect(
    section(page, "Played at").getByRole("link", { name: "Apr 12, 2025" }),
  ).toBeVisible();
  await playedLive.getByRole("link", { name: "Queen" }).click();
  await expect(
    section(page, "Played live by other bands").getByRole("link", { name: "Somebody To Love" }),
  ).toBeVisible();
});

test("a band the radio aired too has a tab of its shows, each song opening to its episodes", async ({
  page,
}) => {
  await page.goto(BOTH);
  const tabs = page.getByRole("navigation", { name: "Artist pages" });
  await expect(tabs.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByText(/^On the radio: /)).toBeVisible();
  await expect(page.getByText(/^Live: 1 concert · 1 with a known setlist · 2 songs/)).toBeVisible();
  await tabs.getByRole("link", { name: "On the radio" }).click();
  await expect(page).toHaveURL(new RegExp(`${BOTH}/radio$`));
  await expect(page.getByText("Sample Show", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to the show" })).toHaveAttribute(
    "href",
    "/shows/sample-show",
  );
  await (await hydrated(page.getByRole("button", { name: "What’s under Red Right Hand" }))).click();
  await expect(
    page.getByRole("link", { name: /^Listen to .+ on Mixcloud$/ }).first(),
  ).toBeVisible();
});

test("old and other addresses lead to the right page, and live pages stay out of search engines", async ({
  page,
  request,
}) => {
  await page.goto(`${BAND}/live`);
  await expect(page).toHaveURL(new RegExp(`${CONCERTS}$`));
  const own = await page.getByRole("link", { name: "Apr 12, 2025" }).getAttribute("href");
  const id = own?.match(/\/live\/(\d+)-/)?.[1];
  if (!own || !id) throw new Error("the concert has no link");
  await page.goto(`${BAND}/live/${id}`);
  await expect(page).toHaveURL(new RegExp(`${own}$`));
  await page.goto(`${BAND}/songs/the-sample-band-sample-original`);
  await expect(page).toHaveURL(/\/songs\/the-sample-band-sample-original\?band=the-sample-band$/);
  for (const path of [BAND, CONCERTS, own, BOTH, `${BOTH}/radio`]) {
    const html = await (await request.get(path)).text();
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
  }
});

test("an artist without concerts keeps their page as it was, with no tabs", async ({ page }) => {
  await page.goto("/artists/queen");
  await expect(page.getByRole("navigation", { name: "Artist pages" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Songs played" })).toBeVisible();
  for (const path of ["/artists/queen/radio", `${BAND}/live/0-x`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
});

test("the Live page lists the bands and every concert, kept to a band and opening a setlist", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Concerts" }).click();
  await expect(page).toHaveURL(/\/live$/);
  await expect(nav.getByRole("link", { name: "Concerts" })).toHaveAttribute("aria-current", "page");
  const bands = section(page, "Bands");
  await expect(bands.getByRole("link")).toHaveText([
    "Nick Cave & The Bad Seeds",
    "The Sample Band",
  ]);
  const concerts = section(page, "Concerts");
  // The one with no known setlist is hidden until asked for.
  await expect(concerts.getByRole("link", { name: "The Sample Band" })).toHaveCount(2);
  await expect(concerts.getByRole("link", { name: "Nick Cave & The Bad Seeds" })).toHaveCount(1);

  await (await hydrated(page.getByLabel("Band", { exact: true }))).selectOption({
    label: "The Sample Band",
  });
  await expect(page).toHaveURL(/band=\d+/);
  await expect(concerts.getByRole("link", { name: "Nick Cave & The Bad Seeds" })).toHaveCount(0);
  await (
    await hydrated(concerts.getByRole("button", { name: "What’s under Apr 12, 2025" }))
  ).click();
  await expect(concerts.getByText("Sample Closer")).toBeVisible();

  await concerts.getByRole("link", { name: "Oldest first" }).click();
  await expect(page).toHaveURL(/band=\d+/);
  await expect(concerts.getByRole("link", { name: /^Jun 1, 2024/ })).toBeVisible();

  await bands.getByRole("link", { name: "The Sample Band" }).click();
  await expect(page).toHaveURL(new RegExp(`${BAND}$`));
});

test("a picked band shows at once and stays while its concerts load", async ({ page }) => {
  await page.goto("/live");
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/live?**", async (route) => {
    if (route.request().headers().rsc === "1") await held;
    await route.continue();
  });
  const picker = await hydrated(page.getByLabel("Band", { exact: true }));
  await picker.selectOption({ label: "The Sample Band" });
  await expect(picker.locator("option:checked")).toHaveText("The Sample Band");
  await expect(page).toHaveURL(/\/live$/);
  release();
  await expect(page).toHaveURL(/band=\d+/);
  await page.unroute("**/live?**");
  await expect(picker.locator("option:checked")).toHaveText("The Sample Band");
});

test("search shows what bands played first, each song under its band, and narrows to concerts", async ({
  page,
}) => {
  await page.goto("/search?q=sample%20original");
  const songs = section(page, "Songs played live");
  await songs.getByRole("link", { name: "Sample Original" }).click();
  await expect(page).toHaveURL(/\/songs\/[^/?]+\?band=the-sample-band$/);

  await page.goto("/search?q=sample%20band");
  const sources = page.getByRole("navigation", { name: "Search in" });
  await expect(sources.getByRole("link", { name: "Everything" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await sources.getByRole("link", { name: "Concerts" }).click();
  await expect(page).toHaveURL(/in=live/);
  await section(page, "Bands").getByRole("link", { name: "The Sample Band" }).click();
  await expect(page).toHaveURL(new RegExp(`${BAND}$`));
});
