import type { Locator, Page, Route } from "@playwright/test";
import { fromField, hydrated, section } from "./sections";
import { expect, test } from "./test";

/** Sets a field as picking from its list does: the whole value at once, in the input event
 * Firefox sends (a plain Event) or the one Chrome sends (replacement text). */
async function pickFromList(
  field: Locator,
  value: string,
  browser: "firefox" | "chrome" = "firefox",
) {
  await field.evaluate(
    (input: HTMLInputElement, [picked, from]) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        input,
        picked,
      );
      const event =
        from === "chrome"
          ? new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" })
          : new Event("input", { bubbles: true });
      input.dispatchEvent(event);
    },
    [value, browser] as const,
  );
}

/** Every address the page moves to from now on, client-side moves included. The address it is
 * on doesn't count: under load the page's own first navigation can be reported late. */
function trackNavigations(page: Page): string[] {
  const start = page.url();
  const visited: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame() && frame.url() !== start) visited.push(frame.url());
  });
  return visited;
}

/** The page's address once every navigation already started has finished: two frames let a
 * transition just started mark itself busy, then nothing may stay busy. */
async function settledSearch(page: Page): Promise<string> {
  for (let frame = 0; frame < 2; frame++) {
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
  }
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  return page.evaluate(() => location.search);
}

/** The search fields of every request for a show's stats from now on, as the filters send them. */
function trackStatsRequests(page: Page): URLSearchParams[] {
  const sent: URLSearchParams[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.includes("/highlights")) sent.push(url.searchParams);
  });
  return sent;
}
/** Counts the highlights popovers' requests, holding each until `release` before answering it. */
async function holdPanelRequests(page: Page, answer = (route: Route) => route.continue()) {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("**/api/highlights/**", async (route) => {
    requests += 1;
    await held;
    await answer(route);
  });
  return { release, requests: () => requests };
}

/** Every episode address a page's HTML names, in its markup or its React data. */
const episodeLinksIn = (html: string) =>
  [...html.matchAll(/\/episodes\/[^"\\]+/g)].map((found) => found[0]);

const pairCount = (page: Page) =>
  section(page.getByRole("region", { name: "Highlights" }), "Played together").getByRole("button", {
    name: "in 2 episodes",
  });

const deepestCatalogue = (page: Page, artist: string) =>
  section(page.getByRole("region", { name: "Highlights" }), "Deepest catalogues")
    .getByRole("listitem")
    .filter({ hasText: artist })
    .getByRole("button", { name: "2 songs" });

async function pickEpisode(page: Page, dropdown: string, episode: RegExp) {
  await page.getByText(dropdown).click();
  await page.getByRole("checkbox", { name: episode }).check();
  await page.keyboard.press("Escape");
}

test("stats count a range's episodes or picked ones, and a new range drops the picks", async ({
  page,
}) => {
  await page.goto("/shows/sample-show");
  await page
    .getByRole("navigation", { name: "Show sections" })
    .getByRole("link", { name: "Highlights" })
    .click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights$/);
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
  await expect(page.getByRole("region", { name: "Highlights" })).toBeVisible();
  await (await fromField(page)).fill("2026-01-01");
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\?from=2026-01-01$/);
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  await page
    .getByRole("list", { name: "Filters in use" })
    .getByRole("link", { name: /^Remove/ })
    .click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights$/);
  await pickEpisode(page, "All 5 episodes", /Jan 9, 2026/);
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\?e=\d+$/);
  await expect(page.getByText("Counted from 1 picked episode")).toBeVisible();
  await page.getByRole("link", { name: "Most played" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played\?e=\d+$/);
  await page.goto("/shows/sample-show/highlights/played");
  await (await fromField(page)).fill("2026-01-01");
  await expect(page).toHaveURL(/from=2026-01-01/);
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  const songs = section(page, "Most played songs");
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toBeVisible();

  await pickEpisode(page, "All 3 in the range", /Jan 9, 2026/);
  await expect(page.getByText("Counted from 1 picked episode")).toBeVisible();
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toHaveCount(0);
  await expect(songs.getByRole("link", { name: "Кукавица" })).toBeVisible();

  await page
    .getByRole("list", { name: "Filters in use" })
    .getByRole("link", { name: "Remove 1 picked episode" })
    .click();
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();

  await pickEpisode(page, "All 3 in the range", /Jan 9, 2026/);
  await expect(page.getByText("Counted from 1 picked episode")).toBeVisible();
  await (await fromField(page)).fill("2026-02-01");
  await expect(page).toHaveURL(/from=2026-02-01/);
  await expect(page.getByText("Counted from 2 analysed episodes")).toBeVisible();
  await expect(page.getByText(/picked/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Count every episode" })).toHaveCount(0);
  await expect(page.getByText("All 2 in the range")).toBeVisible();
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toBeVisible();

  await (await fromField(page)).fill("2030-01-01");
  await expect(page.getByText("No analysed episodes aired between these dates.")).toBeVisible();
  await expect(page.getByText(/Counted from/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Most played songs" })).toHaveCount(0);
  await expect(page.getByText("No songs found in these episodes.")).toHaveCount(0);
});

test("chips name the filters in use and remove them one at a time or all at once", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights/played?from=2026-01-01&genre=Rock&genre=Pop");
  const applied = page.getByRole("list", { name: "Filters in use" });
  await expect(applied.getByRole("listitem")).toHaveText(["From Jan 1, 2026", "Pop", "Rock"]);
  await applied.getByRole("link", { name: "Remove Pop" }).press("Enter");
  await expect(page).toHaveURL(
    /\/shows\/sample-show\/highlights\/played\?from=2026-01-01&genre=Rock$/,
  );
  await expect(applied.getByRole("listitem")).toHaveCount(2);
  await expect(applied).toBeFocused();
  await page.getByRole("link", { name: "Clear all" }).press("Enter");
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played$/);
  await expect(applied.getByRole("listitem")).toHaveCount(0);
  await expect(applied).toBeFocused();
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("");

  await page.goto("/shows/sample-show/highlights/played?from=2025-12-01&song=texas+sun");
  const songs = section(page, "Most played songs");
  const artists = section(page, "Most played artists");
  await expect(songs.getByRole("listitem")).toHaveCount(1);
  await expect(songs.getByRole("link", { name: "Texas Sun" }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Khruangbin" }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Leon Bridges" }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Queen", exact: true })).toHaveCount(0);
  await expect(applied.getByRole("listitem").last()).toHaveText(
    "Texas Sun – Khruangbin & Leon Bridges",
  );
  await page.getByRole("link", { name: "Clear all" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played$/);
  await expect(page.getByLabel("Song", { exact: true })).toHaveValue("");
  await expect(songs.getByRole("link", { name: "Red Right Hand" }).first()).toBeVisible();
});

test("a date typed key by key applies once whole, and Back restores the filters before", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights/played");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
  const from = await fromField(page);
  // On the root, which outlives the field: a new date remounts it.
  await page.evaluate(() => {
    const root = document.documentElement;
    document.addEventListener("change", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "date") {
        root.dataset.seen = `${root.dataset.seen ?? ""} ${event.target.value}`.trim();
      }
    });
  });
  const visited = trackNavigations(page);
  const sent = trackStatsRequests(page);
  await from.pressSequentially("01012026", { delay: 50 });
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  // On the way, the browser took years such as 0202 for whole dates.
  await expect(page.locator("html")).toHaveAttribute("data-seen", /0202-01-01 2026-01-01$/);
  expect(visited).toEqual([
    expect.stringMatching(/\/shows\/sample-show\/highlights\/played\?from=2026-01-01$/),
  ]);
  expect(sent.flatMap((search) => search.getAll("from"))).toEqual(
    sent.flatMap((search) => (search.has("from") ? ["2026-01-01"] : [])),
  );

  await page.goBack();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played$/);
  await expect(from).toHaveValue("");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
});

test("the search narrows the lists and the artist and song fields as it is typed, and one Back undoes it", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights/played");
  const songs = section(page, "Most played songs");
  const artists = section(page, "Most played artists");
  await expect(songs.getByRole("link", { name: "Red Right Hand" }).first()).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search", exact: true });
  const offered = (field: Locator) =>
    field.evaluate((input: HTMLInputElement) =>
      Array.from(input.list?.options ?? [], (option) => option.value),
    );

  const visited = trackNavigations(page);
  await search.pressSequentially("SOMEBODY", { delay: 30 });
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played\?q=SOMEBODY$/);
  await expect(songs.getByRole("listitem")).toHaveCount(3);
  await expect(artists.getByRole("listitem")).toHaveCount(2);
  await expect(artists.getByRole("link", { name: "Aretha Franklin" }).first()).toBeVisible();
  await expect(page.getByRole("list", { name: "Filters in use" })).toContainText("“SOMEBODY”");
  // Each pause of typing loads its results once; the letters before it are never sent alone.
  expect(visited).toHaveLength(1);

  const artist = page.getByLabel("Artist", { exact: true });
  const song = page.getByLabel("Song", { exact: true });
  await expect(artist).toHaveAttribute("placeholder", "2 artists match “SOMEBODY”");
  await expect(song).toHaveAttribute("placeholder", "3 songs match “SOMEBODY”");
  await artist.focus();
  // Most played first.
  await expect.poll(() => offered(artist)).toEqual(["Queen", "Aretha Franklin"]);
  await song.focus();
  await expect.poll(() => offered(song)).toHaveLength(3);

  await search.focus();
  await search.evaluate((input: HTMLInputElement) =>
    input.setSelectionRange(input.value.length, input.value.length),
  );
  await search.pressSequentially(" live", { delay: 30 });
  await expect(page).toHaveURL(/q=SOMEBODY\+live/);
  await expect(songs.getByRole("listitem")).toHaveCount(1);
  await expect(search).toHaveValue("SOMEBODY live");

  // Typing on replaced the search's entry, so one Back goes to the page before it.
  await page.goBack();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played$/);
  await expect(search).toHaveValue("");
  await expect(songs.getByRole("link", { name: "Red Right Hand" }).first()).toBeVisible();
});

test("results stay in view, marked busy, while the next ones load", async ({ page }) => {
  await page.goto("/shows/sample-show/highlights/played");
  const results = page.locator("[aria-busy]", {
    has: page.getByRole("heading", { name: "Most played songs" }),
  });
  await expect(results).toHaveAttribute("aria-busy", "false");
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/highlights/played?**", async (route) => {
    if (route.request().headers().rsc === "1") await held;
    await route.continue();
  });
  await (await fromField(page)).fill("2026-01-01");
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(results.getByRole("link", { name: "Red Right Hand" }).first()).toBeVisible();
  release();
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  await expect(results).toHaveAttribute("aria-busy", "false");
});

test("a box ticked while the last filter still loads applies when its dropdown closes", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights/played");
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/highlights/played?**", async (route) => {
    if (route.request().headers().rsc === "1") await held;
    await route.continue();
  });
  await (await fromField(page)).fill("2026-01-01");
  await page.getByText("Any genre", { exact: true }).filter({ visible: true }).click();
  await page.getByRole("checkbox", { name: "Rock", exact: true }).check();
  release();
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  await page.unroute("**/highlights/played?**");
  await page.getByRole("heading", { level: 1 }).click();
  await expect(page).toHaveURL(
    /\/shows\/sample-show\/highlights\/played\?from=2026-01-01&genre=Rock$/,
  );
});

test("release years apply once whole, a partial one never reaching the address", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights/played");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
  const songs = section(page, "Most played songs").getByRole("listitem");
  await expect(songs).toHaveCount(8);
  const releasedFrom = page.getByLabel("Released from");
  await releasedFrom.pressSequentially("19", { delay: 50 });
  await releasedFrom.press("Tab");
  expect(await settledSearch(page)).toBe("");

  await releasedFrom.fill("");
  const sent = trackStatsRequests(page);
  await releasedFrom.pressSequentially("1980", { delay: 50 });
  await releasedFrom.press("Tab");
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played\?rfrom=1980$/);
  expect(sent.flatMap((search) => search.getAll("rfrom"))).toEqual(
    sent.flatMap((search) => (search.has("rfrom") ? ["1980"] : [])),
  );
  await expect(songs).toHaveCount(3);
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toHaveCount(0);
  await expect(songs.getByRole("link", { name: "Ne lomite mi bagrenje" })).toBeVisible();
});

test("radio stats wait for a show, then open its own stats tab", async ({ page }) => {
  const show = page.getByLabel("Show", { exact: true });
  await page.goto("/stats");
  await expect(show).toHaveValue("");
  await expect(page.getByText("Select a show to see its stats.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Stats views" })).toHaveCount(0);
  await show.selectOption("sample-show");
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights$/);
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();

  await page.goto("/stats");
  await show.selectOption("empty-show");
  await expect(page).toHaveURL(/\/shows\/empty-show\/highlights$/);
  await expect(page.getByText("This show has no analysed episodes yet.")).toBeVisible();
  await expect(page.getByText(/Counted from/)).toHaveCount(0);
});

test("old stats addresses open the show's or band's own tab, keeping their filters", async ({
  page,
}) => {
  await page.goto("/stats/played?show=sample-show&genre=Rock");
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played\?genre=Rock$/);
  await page.goto("/stats/live?band=the-sample-band");
  await expect(page).toHaveURL(/\/artists\/the-sample-band\/highlights$/);
});

test("each filter clears on its own, and offers to only while set", async ({ page }) => {
  await page.goto("/shows/sample-show/highlights/played?from=2026-01-10&genre=Rock&rfrom=1970");
  const clear = (name: string) => page.getByRole("link", { name, exact: true });
  await expect(clear("Clear the end date")).toHaveCount(0);
  await expect(clear("Count every episode")).toHaveCount(0);
  await clear("Clear the start date").click();
  await expect(page).toHaveURL(/\/played\?genre=Rock&rfrom=1970$/);
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("");
  await expect(clear("Clear the start date")).toHaveCount(0);
  await clear("Clear genres").click();
  await expect(page).toHaveURL(/\/played\?rfrom=1970$/);
  await clear("Clear release years").click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played$/);
  await expect(page.getByLabel("Released from")).toHaveValue("");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();

  // A dropdown applies its picks when a click outside closes it.
  await page.getByText("Any genre", { exact: true }).filter({ visible: true }).click();
  const rock = page.getByRole("checkbox", { name: "Rock", exact: true });
  await rock.check();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(rock).toBeHidden();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played\?genre=Rock$/);
  await expect(
    section(page, "Most played songs").getByRole("link", { name: "Red Right Hand" }),
  ).toHaveCount(0);
});

test("on a phone, the stats switch opens the radio's stats, and dropdowns open within an unscrolling page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/stats/live");
  await page
    .getByRole("navigation", { name: "Stats for" })
    .getByRole("link", { name: "Radio shows" })
    .click();
  await expect(page).toHaveURL(/\/stats$/);
  await page.getByLabel("Show", { exact: true }).selectOption("sample-show");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();

  const width = await page.evaluate(() => document.documentElement.clientWidth);
  const noSidewaysScroll = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
  expect(await noSidewaysScroll()).toBe(true);
  for (const button of ["All 5 episodes", "From any country", "Any genre"]) {
    await page.getByText(button, { exact: true }).filter({ visible: true }).click();
    const panel = page.locator("details[open] > div");
    await expect(panel).toBeVisible();
    // The panel moves back on screen once it has opened and measured itself.
    await expect
      .poll(async () => {
        const box = await panel.boundingBox();
        return box !== null && box.x >= 0 && box.x + box.width <= width;
      })
      .toBe(true);
    expect(await noSidewaysScroll()).toBe(true);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  }
});

test("highlights have their own tab, and both tabs keep the filters and a picked artist", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights/played?country=RS");
  const views = page.getByRole("navigation", { name: "Stats views" });
  await views.getByRole("link", { name: "Highlights" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\?country=RS$/);
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(
    highlights.getByRole("link", { name: "Ne lomite mi bagrenje" }).first(),
  ).toBeVisible();
  await expect(highlights.getByText("Played together")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Most played songs" })).toHaveCount(0);

  // React streams in a hidden copy of the filters before showing it.
  await page
    .locator("form")
    .getByText("Only from Serbia", { exact: true })
    .filter({ visible: true })
    .click();
  await page.getByRole("link", { name: "Clear countries" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights$/);
  await expect(highlights.getByText("Songs aired once")).toBeVisible();
  await expect(highlights.getByText("Played together")).toBeVisible();

  await views.getByRole("link", { name: "Most played" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played$/);
  const songs = section(page, "Most played songs");
  const artists = section(page, "Most played artists");
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toBeVisible();
  const artist = page.getByLabel("Artist", { exact: true });
  await artist.fill("queen");
  await artist.press("Enter");
  await expect(page).toHaveURL(/^[^?]*\/shows\/sample-show\/highlights\/played\?artist=queen$/);
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toHaveCount(0);
  await expect(songs.getByRole("link", { name: "Somebody To Love" }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Queen", exact: true }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Khruangbin" })).toHaveCount(0);

  await views.getByRole("link", { name: "Highlights" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\?artist=queen$/);
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();
  await page
    .getByRole("list", { name: "Filters in use" })
    .getByRole("link", { name: "Remove the artist Queen" })
    .click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights$/);
  await expect(artist).toHaveValue("");
});

test("an artist's or song's page opens its own highlights", async ({ page }) => {
  await page.goto("/shows/sample-show/songs");
  await page.getByRole("main").getByRole("link", { name: "Red Right Hand" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Red Right Hand" })).toBeVisible();
  await page.getByRole("link", { name: "See its radio show highlights" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\?artist=.*&song=/);
  const artist = page.getByLabel("Artist", { exact: true });
  const song = page.getByLabel("Song", { exact: true });
  await expect(artist).toHaveValue("Nick Cave & The Bad Seeds");
  await expect(song).toHaveValue("Red Right Hand – Nick Cave & The Bad Seeds");
  const highlights = page.getByRole("region", { name: "Highlights" });
  const glance = section(highlights, "At a glance");
  await expect(glance.getByRole("term")).toHaveText([
    "Plays",
    "Rank",
    "Share of airings",
    "Episodes",
    "First aired",
    "Last aired",
  ]);
  await expect(glance.getByRole("definition")).toHaveText([
    "3",
    "#1",
    "of 8 songs",
    "23.1%",
    "3",
    "Nov 7, 2025",
    "Feb 13, 2026",
  ]);
  const before = section(highlights, "Aired right before");
  await expect(before.getByRole("link", { name: "Somebody To Love" })).toBeVisible();
  await expect(before.getByText("2 times")).toBeVisible();
  await section(highlights, "Aired alongside")
    .getByRole("listitem")
    .filter({ hasText: "Queen" })
    .filter({ hasNotText: "Live" })
    .getByRole("button", { name: "in 2 episodes" })
    .click();
  const shared = page.getByRole("dialog", { name: "Episodes with both it and Red Right Hand" });
  await expect(shared.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
  await page.keyboard.press("Escape");
  await expect(shared).toBeHidden();

  await page.getByRole("button", { name: "Clear song" }).click();
  await expect(page).not.toHaveURL(/song=/);
  await expect(song).toHaveValue("");
  await expect(page.getByRole("button", { name: "Clear both" })).toHaveCount(0);
  await expect(
    highlights.getByRole("heading", { name: "Nick Cave & The Bad Seeds" }),
  ).toBeVisible();

  // Typed letters wait for a pick from the list or Enter.
  const visited = trackNavigations(page);
  await artist.fill("");
  await artist.pressSequentially("Queen");
  expect(await settledSearch(page)).toMatch(/artist=Nick/);
  expect(visited).toEqual([]);
  await artist.fill("");
  await pickFromList(artist, "Queen");
  await expect(page).toHaveURL(/artist=Queen$/);
  // A pick lets go of the field, closing the browser's list of names.
  await expect(artist).not.toBeFocused();
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();
  const songs = section(highlights, "Most played songs");
  await expect(songs.getByRole("listitem")).toHaveCount(2);
  await song.focus();
  const offered = () =>
    song.evaluate((input: HTMLInputElement) =>
      Array.from(input.list?.options ?? [], (option) => option.value),
    );
  await expect
    .poll(offered)
    .toEqual(["Somebody To Love – Queen", "Somebody To Love (Live) – Queen"]);

  await page.getByRole("button", { name: "Clear artist" }).click();
  await expect(page).not.toHaveURL(/artist=/);
  await expect(artist).toHaveValue("");
  await expect.poll(offered).toHaveLength(8);
  await pickFromList(song, "Somebody To Love (Live) – Queen", "chrome");
  await expect(page).toHaveURL(/artist=Queen&song=Somebody/);
  await expect(artist).toHaveValue("Queen");
  await expect(highlights.getByRole("heading", { name: "Somebody To Love (Live)" })).toBeVisible();
  await page.getByRole("button", { name: "Clear artist" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\?song=Somebody[^&]*$/);
  await expect(artist).toHaveValue("");
  await expect(song).toHaveValue("Somebody To Love (Live) – Queen");
  await expect(highlights.getByRole("heading", { name: "Somebody To Love (Live)" })).toBeVisible();

  await artist.fill("Nobody");
  await artist.press("Enter");
  await expect(artist).not.toBeFocused();
  await expect(page.getByText("Nothing called “Nobody” aired in these episodes.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear both" })).toHaveCount(0);
  await song.fill("Nothing");
  await song.press("Enter");
  await expect(page.getByText("Nothing called “Nothing” aired in these episodes.")).toBeVisible();
  await page.getByRole("button", { name: "Clear both" }).click();
  await expect(page).not.toHaveURL(/artist=|song=/);
  await expect(artist).toHaveValue("");
  await expect(song).toHaveValue("");
  await expect(highlights.getByText("Played together")).toBeVisible();
});

test("picking a song keeps the picked artist when the song credits them", async ({ page }) => {
  await page.goto("/shows/sample-show/highlights?artist=Leon%20Bridges");
  const artist = page.getByLabel("Artist", { exact: true });
  await expect(artist).toHaveValue("Leon Bridges");
  // A pick before the page's scripts run is lost, and leaves its text behind for React to
  // ignore as unchanged, so each try starts from an empty field.
  const song = page.getByLabel("Song", { exact: true });
  await expect(async () => {
    await pickFromList(song, "");
    await pickFromList(song, "Texas Sun – Khruangbin & Leon Bridges");
    await expect(page).toHaveURL(/artist=Leon\+Bridges&song=Texas/, { timeout: 1000 });
  }).toPass();
  await expect(artist).toHaveValue("Leon Bridges");
});

test("highlights find a song by its title alone, and keep only the picked genres", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights");
  const song = page.getByLabel("Song", { exact: true });
  await song.fill("red right hand");
  await song.press("Enter");
  await expect(page).toHaveURL(/song=red\+right\+hand/);
  await expect(song).toHaveValue("Red Right Hand – Nick Cave & The Bad Seeds");
  await expect(page.getByText(/aired in these episodes/)).toHaveCount(0);
  await page.getByRole("button", { name: "Clear song" }).click();
  await expect(page).not.toHaveURL(/song=/);

  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(highlights.getByRole("link", { name: "Кукавица" }).first()).toBeVisible();
  await page.getByText("Any genre", { exact: true }).filter({ visible: true }).click();
  await page.getByRole("checkbox", { name: "Rock", exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\?genre=Rock$/);
  await expect(
    page.getByRole("group").getByText("Rock", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(highlights.getByRole("link", { name: "Кукавица" })).toHaveCount(0);
  await expect(highlights.getByRole("link", { name: /^Somebody To Love/ }).first()).toBeVisible();
});

test("a picked artist's song count opens its episodes, and the pick rides along a new filter", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights?artist=Queen");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();
  await section(highlights, "Most played songs")
    .getByRole("listitem")
    .filter({ hasText: "Somebody To Love" })
    .filter({ hasNotText: "Live" })
    .getByRole("button")
    .click();
  const panel = page.getByRole("dialog", { name: "Episodes with Somebody To Love" });
  await expect(panel.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  await (await fromField(page)).fill("2026-01-01");
  await expect(page).toHaveURL(/from=2026-01-01/);
  await expect(page).toHaveURL(/artist=Queen/);
  await expect(page.getByLabel("Artist", { exact: true })).toHaveValue("Queen");
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();
  await expect(section(highlights, "Most played songs").getByRole("listitem")).toHaveCount(2);
});

test("highlight panels list what their count counts, and link onwards", async ({ page }) => {
  await page.goto("/shows/sample-show/highlights");
  const highlights = page.getByRole("region", { name: "Highlights" });

  const together = section(highlights, "Played together").getByRole("listitem");
  await expect(together).toHaveCount(1);
  await expect(together).toContainText(["Somebody To Love · Queen"]);
  await expect(together).toContainText(["Red Right Hand · Nick Cave & The Bad Seeds"]);

  await highlights.getByRole("button", { name: "1980s: 1 airing" }).click();
  const eighties = page.getByRole("dialog", { name: "Most played from the 1980s" });
  await expect(eighties.getByRole("listitem")).toHaveText([
    /^Ne lomite mi bagrenje · Đorđe Balašević\s*1 play$/,
  ]);
  await page.keyboard.press("Escape");
  await expect(eighties).toBeHidden();

  await deepestCatalogue(page, "Queen").click();
  const queen = page.getByRole("dialog", { name: "Songs by Queen" });
  await expect(queen.getByRole("listitem")).toHaveText([
    /^Somebody To Love\s*2 plays$/,
    /^Somebody To Love \(Live\)\s*1 play$/,
  ]);
  await page.keyboard.press("Escape");
  await expect(queen).toBeHidden();

  await pairCount(page).click();
  await page.getByRole("dialog", { name: "Episodes with both" }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/episodes\//);
  await page.goBack();
  await highlights
    .getByRole("listitem")
    .getByRole("link", { name: "Queen", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/artists\/queen$/);
});

test("every highlight's count opens what it counts", async ({ page }) => {
  await page.goto("/shows/sample-show/highlights");
  const highlights = page.getByRole("region", { name: "Highlights" });
  const opened = async (title: string, items: (string | RegExp)[]) => {
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog.getByRole("listitem")).toHaveText(items);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  };

  await section(highlights, "Openers").getByRole("button", { name: "2 episodes" }).click();
  await opened("Episodes Somebody To Love opened", ["Feb 13, 2026", "Nov 7, 2025"]);
  await section(highlights, "Streaks").getByRole("button", { name: "2 in a row" }).click();
  await opened("Red Right Hand, episodes in a row", ["Dec 5, 2025", "Nov 7, 2025"]);
  await section(highlights, "Genres").getByRole("button").first().click();
  await expect(page.getByRole("dialog")).toHaveAccessibleName(/^Most played /);
  await page.keyboard.press("Escape");
  await highlights.getByRole("button", { name: /^Nov 2025:/ }).click();
  await opened("New in Nov 2025", [
    /^Red Right Hand · Nick Cave & The Bad Seeds\s*Nov 7, 2025$/,
    /^Somebody To Love · Queen\s*Nov 7, 2025$/,
  ]);
  await highlights.getByRole("button", { name: /^2026:/ }).click();
  await opened("Most aired in 2026, with their age", [
    /^Кукавица · Цеца\s*20 yrs$/,
    /^Somebody To Love · Queen\s*50 yrs$/,
    /^Ne lomite mi bagrenje · Đorđe Balašević\s*41 yrs$/,
  ]);
});

test("highlights list openers, closers and streaks, and chart newcomers and the music's age", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(section(highlights, "Openers").getByRole("listitem")).toHaveText([
    /^Somebody To Love · Queen\s*2 episodes$/,
  ]);
  await expect(section(highlights, "Closers").getByRole("listitem")).toHaveText([
    /^Кукавица · Цеца\s*2 episodes$/,
  ]);
  await expect(section(highlights, "Streaks").getByRole("listitem")).toHaveText([
    /^Red Right Hand · Nick Cave & The Bad Seeds\s*Nov 7, 2025 to Dec 5, 2025\s*2 in a row$/,
  ]);
  const rows = (heading: string) => section(highlights, heading).getByRole("row");
  await expect(rows("Newcomers")).toHaveText([
    /^Month\s*New songs$/,
    /^Nov 2025\s*2$/,
    /^Dec 2025\s*2$/,
    /^Jan 2026\s*2$/,
    /^Feb 2026\s*2$/,
  ]);
  await expect(rows("The music’s age")).toHaveText([
    /^Year\s*Typical age in years$/,
    /^2025\s*6$/,
    /^2026\s*20$/,
  ]);

  // One year aired, and no song opening or running twice in a row, leave nothing to show.
  await page.goto("/shows/sample-show/highlights?from=2026-01-01");
  await expect(section(highlights, "Closers").getByRole("listitem")).toHaveText([
    /^Кукавица · Цеца\s*2 episodes$/,
  ]);
  await expect(rows("Newcomers")).toHaveCount(3);
  for (const heading of ["Openers", "Streaks", "The music’s age"]) {
    await expect(highlights.getByRole("heading", { name: heading, exact: true })).toHaveCount(0);
  }

  await page.goto("/shows/sample-show/highlights?genre=Rock");
  await expect(section(highlights, "Openers").getByRole("listitem")).toHaveText([
    /^Somebody To Love · Queen/,
  ]);
  await expect(highlights.getByRole("heading", { name: "Closers", exact: true })).toHaveCount(0);

  await page.goto("/shows/sample-show/highlights?artist=Nick%20Cave%20%26%20The%20Bad%20Seeds");
  await expect(
    highlights.getByRole("heading", { name: "Nick Cave & The Bad Seeds" }),
  ).toBeVisible();
  await expect(section(highlights, "Streaks").getByRole("listitem")).toHaveText([
    /^Red Right Hand/,
  ]);
  await expect(highlights.getByRole("heading", { name: "Openers", exact: true })).toHaveCount(0);
});

test("the highlights page sends no popover's list until it opens", async ({ page, request }) => {
  const address = "/shows/sample-show/highlights";
  const body = await (await request.get(address)).text();
  expect(body).toContain("Played together");
  // Only the cards that list episodes link to any: a popover's list would add others.
  await page.goto(address);
  const cards = page.getByRole("region", { name: /^(Across the years|Around the world)$/ });
  const links = cards.locator('a[href^="/episodes/"]');
  // The cards stream in after the page starts: evaluateAll reads what is there, without waiting.
  await expect(links.first()).toBeVisible();
  const listed = await links.evaluateAll((found) => found.map((link) => link.getAttribute("href")));
  expect(listed.length).toBeGreaterThan(0);
  expect(new Set(episodeLinksIn(body))).toEqual(new Set(listed));
  const picked = await (await request.get("/shows/sample-show/highlights?artist=Queen")).text();
  expect(picked).toContain("Most played songs");
  expect(picked).not.toContain("/episodes/");
});

test("a popover shows it is loading, says when it failed, and loads its list once on Try again", async ({
  page,
}) => {
  let answered = 0;
  const { release, requests } = await holdPanelRequests(page, (route) =>
    ++answered === 1 ? route.fulfill({ status: 500 }) : route.continue(),
  );
  await page.goto("/shows/sample-show/highlights");
  const both = page.getByRole("dialog", { name: "Episodes with both" });
  const reopen = async () => {
    await page.keyboard.press("Escape");
    await page.mouse.move(0, 0);
    await expect(both).toBeHidden();
    await pairCount(page).click();
  };
  await pairCount(page).click();
  await expect(both.locator('[aria-busy="true"]')).toBeVisible();
  await reopen();
  await expect(both.locator('[aria-busy="true"]')).toBeVisible();
  release();
  await expect(both.getByText("This couldn’t be loaded.")).toBeVisible();
  await both.getByRole("button", { name: "Try again" }).click();
  await expect(both.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
  await expect(both.locator('[aria-busy="true"]')).toHaveCount(0);
  await reopen();
  await expect(both.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
  expect(requests()).toBe(2);
});

test("a popover opened from the keyboard keeps focus with what it shows, failed or loaded", async ({
  page,
}) => {
  let pairAsked = 0;
  let releaseLast = () => {};
  const lastHeld = new Promise<void>((resolve) => {
    releaseLast = resolve;
  });
  // The first three pair requests (open, Try again, hover reopen) and every other panel's fail;
  // the fourth is held until the test has checked focus, then loads.
  const { release, requests } = await holdPanelRequests(page, async (route) => {
    if (!route.request().url().includes("/api/highlights/pair?") || ++pairAsked <= 3) {
      return route.abort();
    }
    await lastHeld;
    return route.continue();
  });
  await page.goto("/shows/sample-show/highlights");
  await pairCount(page).focus();
  await page.keyboard.press("Enter");
  const both = page.getByRole("dialog", { name: "Episodes with both" });
  const tryAgain = both.getByRole("button", { name: "Try again" });
  await expect(both).toBeFocused();
  release();
  await expect(tryAgain).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(requests).toBe(2);
  await expect(tryAgain).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(pairCount(page)).toBeFocused();
  await pairCount(page).hover();
  await expect(tryAgain).toBeVisible();
  await expect(pairCount(page)).toBeFocused();
  await expect(both.getByText("This couldn’t be loaded.")).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(both).toBeHidden();

  const highlights = page.getByRole("region", { name: "Highlights" });
  for (const [open, title] of [
    [highlights.getByRole("button", { name: "1980s: 1 airing" }), "Most played from the 1980s"],
    [deepestCatalogue(page, "Queen"), "Songs by Queen"],
  ] as const) {
    await open.click();
    const panel = page.getByRole("dialog", { name: title });
    await expect(panel.getByText("This couldn’t be loaded.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  }

  await pairCount(page).focus();
  await page.keyboard.press("Enter");
  await expect(both).toBeFocused();
  releaseLast();
  await expect(both.getByRole("listitem")).toHaveCount(2);
  await expect(both).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(both.getByRole("link", { name: "Feb 13, 2026" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(pairCount(page)).toBeFocused();
});

test("a popover lists the current filters' rows after a filter changes", async ({ page }) => {
  await page.goto("/shows/sample-show/highlights?from=2026-01-01");
  const queen = deepestCatalogue(page, "Queen");
  const panel = page.getByRole("dialog", { name: "Songs by Queen" });
  await queen.click();
  await expect(panel.getByRole("listitem").first()).toHaveText(/^Somebody To Love\s*1 play$/);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Clear the start date" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights$/);
  await queen.click();
  await expect(panel.getByRole("listitem").first()).toHaveText(/^Somebody To Love\s*2 plays$/);
});

test("Clear both leaves focus in the artist field, and an artist that didn't air empties most played", async ({
  page,
}) => {
  await page.goto("/shows/sample-show/highlights/played?artist=queen&song=somebody+to+love");
  const artist = page.getByLabel("Artist", { exact: true });
  await page.getByRole("button", { name: "Clear both" }).click();
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played$/);
  await expect(artist).toBeFocused();

  await artist.fill("nobody");
  await artist.press("Enter");
  await expect(page).toHaveURL(/\/shows\/sample-show\/highlights\/played\?artist=nobody$/);
  await expect(page.getByText("Nothing called “nobody” aired in these episodes.")).toBeVisible();
  await expect(section(page, "Most played songs").getByRole("link")).toHaveCount(0);
  await expect(section(page, "Most played artists").getByRole("link")).toHaveCount(0);
});

test("a picked artist another filter leaves out isn't called missing", async ({ page }) => {
  for (const [filter, name] of [
    ["artist=khruangbin&country=GB", "Khruangbin"],
    ["artist=queen&genre=Jazz", "Queen"],
  ] as const) {
    await page.goto(`/shows/sample-show/highlights?${filter}`);
    await expect(page.getByLabel("Artist", { exact: true })).toHaveValue(name);
    await expect(page.getByText(/^Nothing called/)).toHaveCount(0);
    await expect(section(page, "Most played songs").getByRole("link")).toHaveCount(0);
  }
});

test("concert stats pick a band by name, then open its own stats tabs", async ({ page }) => {
  await page.goto("/stats");
  await page
    .getByRole("navigation", { name: "Stats for" })
    .getByRole("link", { name: "Concerts" })
    .click();
  await expect(page).toHaveURL(/\/stats\/live$/);
  await expect(page.getByText("Pick a band to see its stats.")).toBeVisible();
  await page.getByRole("combobox", { name: "Band", exact: true }).fill("sample");
  await page.getByRole("option", { name: "The Sample Band" }).click();
  await expect(page).toHaveURL(/\/artists\/the-sample-band\/highlights$/);
  await expect(page.getByText("Counted from 3 concerts, 2 with a known setlist")).toBeVisible();
  await expect(section(page, "Openers").getByText("2 · 100%")).toBeVisible();

  await (await hydrated(page.getByLabel("Tour", { exact: true }))).selectOption({
    label: "Early Tour · 1 concert, 2024",
  });
  await expect(page).toHaveURL(/\/highlights\?tour=\d+$/);
  await expect(page.getByText("Counted from 1 concert, 1 with a known setlist")).toBeVisible();
  await expect(section(page, "Openers").getByText("1 · 100%")).toBeVisible();

  const tabs = page.getByRole("navigation", { name: "Stats views" });
  await tabs.getByRole("link", { name: "Most played" }).click();
  await expect(page).toHaveURL(/\/artists\/the-sample-band\/highlights\/played\?tour=\d+$/);
  await expect(page.getByRole("link", { name: "Sample Original" }).first()).toBeVisible();
  await page.getByRole("link", { name: "Remove Tour Early Tour" }).click();
  await expect(page).toHaveURL(/\/artists\/the-sample-band\/highlights\/played$/);
  await expect(page.getByText("Counted from 3 concerts, 2 with a known setlist")).toBeVisible();
});
