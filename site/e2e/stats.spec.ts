import { expect, type Locator, type Page, type Route, test } from "@playwright/test";

import { section } from "./sections";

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

/** Every address the page moves to from now on, client-side moves included. */
function trackNavigations(page: Page): string[] {
  const visited: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) visited.push(frame.url());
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

/** The search fields of every request for a stats page from now on, as the filters send them. */
function trackStatsRequests(page: Page): URLSearchParams[] {
  const sent: URLSearchParams[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/stats")) sent.push(url.searchParams);
  });
  return sent;
}

test("stats count a show's episodes in a date range, then picked ones", async ({ page }) => {
  await page.goto("/shows/sample-show");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(page.getByLabel("Show", { exact: true })).toHaveValue("sample-show");
  await page.getByLabel("From", { exact: true }).fill("2026-01-01");
  await expect(page).toHaveURL(/from=2026-01-01/);
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  const songs = section(page, "Most played songs");
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toBeVisible();

  await page.getByText("All 3 in the range").click();
  await page.getByRole("checkbox", { name: /Jan 9, 2026/ }).check();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Counted from 1 picked episode")).toBeVisible();
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toHaveCount(0);
  await expect(songs.getByRole("link", { name: "Кукавица" })).toBeVisible();

  await page
    .getByRole("list", { name: "Filters in use" })
    .getByRole("link", { name: "Remove 1 picked episode" })
    .click();
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
});

test("chips name the filters in use and remove them one at a time or all at once", async ({
  page,
}) => {
  await page.goto("/stats?show=sample-show&from=2026-01-01&genre=Rock&genre=Pop");
  const applied = page.getByRole("list", { name: "Filters in use" });
  await expect(applied.getByRole("listitem")).toHaveText([
    "Sample Show",
    "From Jan 1, 2026",
    "Pop",
    "Rock",
  ]);
  await applied.getByRole("link", { name: "Remove Pop" }).press("Enter");
  await expect(page).toHaveURL(/\/stats\?show=sample-show&from=2026-01-01&genre=Rock$/);
  await expect(applied.getByRole("listitem")).toHaveCount(3);
  await expect(applied).toBeFocused();
  await page.getByRole("link", { name: "Clear all" }).press("Enter");
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(applied.getByRole("listitem")).toHaveText(["Sample Show"]);
  await expect(applied).toBeFocused();
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("");
});

test("Back restores the filters the page had before", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
  const from = page.getByLabel("From", { exact: true });
  await from.fill("2026-01-01");
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(from).toHaveValue("");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
});

test("a date typed key by key applies once, when its year is whole", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
  const from = page.getByLabel("From", { exact: true });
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
  expect(visited).toEqual([expect.stringMatching(/\/stats\?show=sample-show&from=2026-01-01$/)]);
  expect(sent.flatMap((search) => search.getAll("from"))).toEqual(
    sent.flatMap((search) => (search.has("from") ? ["2026-01-01"] : [])),
  );
});

test("release years apply once whole", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  const songs = section(page, "Most played songs").getByRole("listitem");
  await expect(songs).toHaveCount(8);
  const sent = trackStatsRequests(page);
  const releasedFrom = page.getByLabel("Released from");
  await releasedFrom.pressSequentially("1980", { delay: 50 });
  await releasedFrom.press("Tab");
  await expect(page).toHaveURL(/\/stats\?show=sample-show&rfrom=1980$/);
  expect(sent.flatMap((search) => search.getAll("rfrom"))).toEqual(
    sent.flatMap((search) => (search.has("rfrom") ? ["1980"] : [])),
  );
  await expect(songs).toHaveCount(3);
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toHaveCount(0);
  await expect(songs.getByRole("link", { name: "Ne lomite mi bagrenje" })).toBeVisible();
});

test("a partial release year never reaches the address", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
  const releasedFrom = page.getByLabel("Released from");
  await releasedFrom.pressSequentially("19", { delay: 50 });
  await releasedFrom.press("Tab");
  expect(await settledSearch(page)).toBe("?show=sample-show");
});

test("picks a new date range leaves out are dropped", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  await page.getByText("All 5 episodes").click();
  await page.getByRole("checkbox", { name: /Jan 9, 2026/ }).check();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Counted from 1 picked episode")).toBeVisible();

  await page.getByLabel("From", { exact: true }).fill("2026-02-01");
  await expect(page).toHaveURL(/from=2026-02-01/);
  await expect(page.getByText("Counted from 2 analysed episodes")).toBeVisible();
  await expect(page.getByText(/picked/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Count every episode" })).toHaveCount(0);
  await expect(page.getByText("All 2 in the range")).toBeVisible();
  await expect(
    section(page, "Most played songs").getByRole("link", { name: "Red Right Hand" }),
  ).toBeVisible();
});

test("changing the show drops the episodes picked in the last one", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  await page.getByText("All 5 episodes").click();
  await page.getByRole("checkbox", { name: /Jan 9, 2026/ }).check();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/&e=\d+$/);
  await page.getByLabel("Show", { exact: true }).selectOption("empty-show");
  await expect(page).toHaveURL(/\/stats\?show=empty-show$/);
  await expect(page.getByText("This show has no analysed episodes yet.")).toBeVisible();
  await expect(page.getByText(/Counted from/)).toHaveCount(0);
  await expect(page.getByText("No songs found in these episodes.")).toHaveCount(0);
});

test("a range no analysed episode aired in says so, and nothing more", async ({ page }) => {
  await page.goto("/stats?show=sample-show&from=2030-01-01");
  await expect(page.getByText("No analysed episodes aired between these dates.")).toBeVisible();
  await expect(page.getByText(/Counted from/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Most played songs" })).toHaveCount(0);
  await expect(page.getByText("No songs found in these episodes.")).toHaveCount(0);
});

test("a dropdown applies its picks when a click outside closes it", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  await page.getByText("Any genre", { exact: true }).filter({ visible: true }).click();
  const rock = page.getByRole("checkbox", { name: "Rock", exact: true });
  await rock.check();
  await page.getByRole("heading", { level: 1, name: "Stats" }).click();
  await expect(rock).toBeHidden();
  await expect(page).toHaveURL(/\/stats\?show=sample-show&genre=Rock$/);
  await expect(
    section(page, "Most played songs").getByRole("link", { name: "Red Right Hand" }),
  ).toHaveCount(0);
});

test("results stay in view, marked busy, while the next ones load", async ({ page }) => {
  await page.goto("/stats?show=sample-show");
  const results = page.locator("[aria-busy]", {
    has: page.getByRole("heading", { name: "Most played songs" }),
  });
  await expect(results).toHaveAttribute("aria-busy", "false");
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/stats?**", async (route) => {
    if (route.request().headers().rsc === "1") await held;
    await route.continue();
  });
  await page.getByLabel("From", { exact: true }).fill("2026-01-01");
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(results.getByRole("link", { name: "Red Right Hand" }).first()).toBeVisible();
  release();
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
  await expect(results).toHaveAttribute("aria-busy", "false");
});

test("on a phone, dropdowns open within the screen and the page never scrolls sideways", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/stats?show=sample-show");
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

test("highlights have their own tab, which keeps the filters", async ({ page }) => {
  await page.goto("/stats?show=sample-show&country=RS");
  await page
    .getByRole("navigation", { name: "Stats views" })
    .getByRole("link", { name: "Highlights" })
    .click();
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show&country=RS$/);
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
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show$/);
  await expect(highlights.getByText("Songs aired once")).toBeVisible();
  await expect(highlights.getByText("Played together")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Stats views" })
    .getByRole("link", { name: "Most played" })
    .click();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(page.getByRole("heading", { name: "Most played songs" })).toBeVisible();
});

test("an artist's or song's page opens its own highlights", async ({ page }) => {
  await page.goto("/shows/sample-show/songs");
  await page.getByRole("main").getByRole("link", { name: "Red Right Hand" }).click();
  await page.getByRole("link", { name: "See its highlights" }).click();
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show&artist=.*&song=/);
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
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show&song=Somebody[^&]*$/);
  await expect(artist).toHaveValue("");
  await expect(song).toHaveValue("Somebody To Love (Live) – Queen");
  await expect(highlights.getByRole("heading", { name: "Somebody To Love (Live)" })).toBeVisible();

  await artist.fill("Nobody");
  await artist.press("Enter");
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

test("songs and artists aired only outside a show offer no highlights", async ({ page }) => {
  for (const path of ["/artists/queen-2", "/songs/queen-crown-jewels"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "See its highlights" })).toHaveCount(0);
  }
});

test("picking a song keeps the picked artist when the song credits them", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show&artist=Leon%20Bridges");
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

test("a song typed by its title alone is found", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show");
  const song = page.getByLabel("Song", { exact: true });
  await song.fill("red right hand");
  await song.press("Enter");
  await expect(page).toHaveURL(/song=red\+right\+hand/);
  await expect(song).toHaveValue("Red Right Hand – Nick Cave & The Bad Seeds");
  await expect(page.getByText(/aired in these episodes/)).toHaveCount(0);
});

test("most played keeps a picked artist's songs, and the pick follows to highlights", async ({
  page,
}) => {
  await page.goto("/stats?show=sample-show");
  const songs = section(page, "Most played songs");
  const artists = section(page, "Most played artists");
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toBeVisible();
  const artist = page.getByLabel("Artist", { exact: true });
  await artist.fill("queen");
  await artist.press("Enter");
  await expect(page).toHaveURL(/^[^?]*\/stats\?show=sample-show&artist=queen$/);
  await expect(songs.getByRole("link", { name: "Red Right Hand" })).toHaveCount(0);
  await expect(songs.getByRole("link", { name: "Somebody To Love" }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Queen", exact: true }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Khruangbin" })).toHaveCount(0);

  await page
    .getByRole("navigation", { name: "Stats views" })
    .getByRole("link", { name: "Highlights" })
    .click();
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show&artist=queen$/);
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();

  await page
    .getByRole("list", { name: "Filters in use" })
    .getByRole("link", { name: "Remove the artist Queen" })
    .click();
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show$/);
  await expect(artist).toHaveValue("");
});

test("most played keeps a picked song and its artists, and Clear all drops the pick", async ({
  page,
}) => {
  await page.goto("/stats?show=sample-show&from=2025-12-01&song=texas+sun");
  const songs = section(page, "Most played songs");
  const artists = section(page, "Most played artists");
  await expect(songs.getByRole("listitem")).toHaveCount(1);
  await expect(songs.getByRole("link", { name: "Texas Sun" }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Khruangbin" }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Leon Bridges" }).first()).toBeVisible();
  await expect(artists.getByRole("link", { name: "Queen", exact: true })).toHaveCount(0);
  const applied = page.getByRole("list", { name: "Filters in use" });
  await expect(applied.getByRole("listitem").last()).toHaveText(
    "Texas Sun – Khruangbin & Leon Bridges",
  );

  await page.getByRole("link", { name: "Clear all" }).click();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(page.getByLabel("Song", { exact: true })).toHaveValue("");
  await expect(songs.getByRole("link", { name: "Red Right Hand" }).first()).toBeVisible();
});

test("a picked artist rides along when a filter changes", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show&artist=Queen");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();
  await page.getByLabel("From", { exact: true }).fill("2026-01-01");
  await expect(page).toHaveURL(/from=2026-01-01/);
  await expect(page).toHaveURL(/artist=Queen/);
  await expect(page.getByLabel("Artist", { exact: true })).toHaveValue("Queen");
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();
  const songs = section(highlights, "Most played songs");
  await expect(songs.getByRole("listitem")).toHaveCount(2);
});

test("the show picker's arrow sits inside it, with or without a show", async ({ page }) => {
  for (const address of ["/stats", "/stats?show=sample-show"]) {
    await page.goto(address);
    await expect(page.locator("#stats-show")).toBeVisible();
    const field = await page.locator("#stats-show").boundingBox();
    const arrow = await page.locator("#stats-show + svg").boundingBox();
    if (!field || !arrow) throw new Error("the show picker or its arrow has no box");
    expect(arrow.x).toBeGreaterThan(field.x);
    expect(arrow.x + arrow.width).toBeLessThanOrEqual(field.x + field.width);
  }
});

test("stats wait for a show to be picked", async ({ page }) => {
  await page.goto("/stats");
  await expect(page.getByLabel("Show", { exact: true })).toHaveValue("");
  await expect(page.getByText("Select a show to see its stats.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Stats views" })).toHaveCount(0);
  await page.getByLabel("Show", { exact: true }).selectOption("sample-show");
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
});

test("a song's artist in highlights opens the artist's page", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await highlights
    .getByRole("listitem")
    .getByRole("link", { name: "Queen", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/artists\/queen$/);
});

test("a count in highlights opens the episodes it counts", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await highlights
    .getByRole("button", { name: /^in \d+ episodes$/ })
    .first()
    .click();
  const panel = page.getByRole("dialog", { name: "Episodes with both" });
  await expect(panel).toBeVisible();
  await panel.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/episodes\//);
});

test("highlight panels list what their count counts", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show");
  const highlights = page.getByRole("region", { name: "Highlights" });

  const together = section(highlights, "Played together").getByRole("listitem");
  await expect(together).toHaveCount(1);
  await expect(together).toContainText(["Somebody To Love · Queen"]);
  await expect(together).toContainText(["Red Right Hand · Nick Cave & The Bad Seeds"]);
  await together.getByRole("button", { name: "in 2 episodes" }).click();
  const both = page.getByRole("dialog", { name: "Episodes with both" });
  await expect(both.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
  await page.keyboard.press("Escape");
  await expect(both).toBeHidden();

  await highlights.getByRole("button", { name: "1980s: 1 airing" }).click();
  const eighties = page.getByRole("dialog", { name: "Most played from the 1980s" });
  await expect(eighties.getByRole("listitem")).toHaveText([
    /^Ne lomite mi bagrenje · Đorđe Balašević\s*1 play$/,
  ]);
  await page.keyboard.press("Escape");
  await expect(eighties).toBeHidden();

  await section(highlights, "Deepest catalogues")
    .getByRole("listitem")
    .filter({ hasText: "Queen" })
    .getByRole("button", { name: "2 songs" })
    .click();
  const queen = page.getByRole("dialog", { name: "Songs by Queen" });
  await expect(queen.getByRole("listitem")).toHaveText([
    /^Somebody To Love\s*2 plays$/,
    /^Somebody To Love \(Live\)\s*1 play$/,
  ]);
});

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

const pairCount = (page: Page) =>
  section(page.getByRole("region", { name: "Highlights" }), "Played together").getByRole("button", {
    name: "in 2 episodes",
  });

test("the highlights page sends no popover's list until it opens", async ({ request }) => {
  const body = await (await request.get("/stats/highlights?show=sample-show")).text();
  expect(body).toContain("Played together");
  expect(body).not.toContain("/episodes/");
  const picked = await (
    await request.get("/stats/highlights?show=sample-show&artist=Queen")
  ).text();
  expect(picked).toContain("Most played songs");
  expect(picked).not.toContain("/episodes/");
});

test("every kind of popover says when its list couldn't be loaded", async ({ page }) => {
  await page.route("**/api/highlights/**", (route) => route.abort());
  await page.goto("/stats/highlights?show=sample-show");
  const highlights = page.getByRole("region", { name: "Highlights" });
  for (const [open, title] of [
    [pairCount(page), "Episodes with both"],
    [highlights.getByRole("button", { name: "1980s: 1 airing" }), "Most played from the 1980s"],
    [
      section(highlights, "Deepest catalogues")
        .getByRole("listitem")
        .filter({ hasText: "Queen" })
        .getByRole("button", { name: "2 songs" }),
      "Songs by Queen",
    ],
  ] as const) {
    await open.click();
    const panel = page.getByRole("dialog", { name: title });
    await expect(panel.getByText("This couldn’t be loaded.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  }
});

test("a popover whose list failed loads it on Try again", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/highlights/**", (route) =>
    ++requests === 1 ? route.fulfill({ status: 500 }) : route.continue(),
  );
  await page.goto("/stats/highlights?show=sample-show");
  await pairCount(page).click();
  const both = page.getByRole("dialog", { name: "Episodes with both" });
  await expect(both.getByText("This couldn’t be loaded.")).toBeVisible();
  await both.getByRole("button", { name: "Try again" }).click();
  await expect(both.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  await expect(both).toBeHidden();
  await pairCount(page).click();
  await expect(both.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
  expect(requests).toBe(2);
});

test("a popover shows it is loading, and asks for its list once", async ({ page }) => {
  const { release, requests } = await holdPanelRequests(page);
  await page.goto("/stats/highlights?show=sample-show");
  await pairCount(page).click();
  const both = page.getByRole("dialog", { name: "Episodes with both" });
  await expect(both.locator('[aria-busy="true"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  await expect(both).toBeHidden();
  await pairCount(page).click();
  await expect(both.locator('[aria-busy="true"]')).toBeVisible();
  release();
  await expect(both.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
  await expect(both.locator('[aria-busy="true"]')).toHaveCount(0);
  expect(requests()).toBe(1);
});

test("a popover opened from the keyboard reaches its list once loaded", async ({ page }) => {
  const { release } = await holdPanelRequests(page);
  await page.goto("/stats/highlights?show=sample-show");
  await pairCount(page).focus();
  await page.keyboard.press("Enter");
  const both = page.getByRole("dialog", { name: "Episodes with both" });
  await expect(both).toBeFocused();
  release();
  await expect(both.getByRole("listitem")).toHaveCount(2);
  await page.keyboard.press("Tab");
  await expect(both.getByRole("link", { name: "Feb 13, 2026" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(pairCount(page)).toBeFocused();
});

test("a popover that fails moves focus to Try again only if focus was in it", async ({ page }) => {
  const { release, requests } = await holdPanelRequests(page, (route) => route.abort());
  await page.goto("/stats/highlights?show=sample-show");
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
});

test("a popover lists the current filters' rows after a filter changes", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show&from=2026-01-01");
  const highlights = page.getByRole("region", { name: "Highlights" });
  const queen = section(highlights, "Deepest catalogues")
    .getByRole("listitem")
    .filter({ hasText: "Queen" })
    .getByRole("button", { name: "2 songs" });
  const panel = page.getByRole("dialog", { name: "Songs by Queen" });
  await queen.click();
  await expect(panel.getByRole("listitem").first()).toHaveText(/^Somebody To Love\s*1 play$/);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Clear the start date" }).click();
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show$/);
  await queen.click();
  await expect(panel.getByRole("listitem").first()).toHaveText(/^Somebody To Love\s*2 plays$/);
});

test("a song's count opens the episodes it aired in", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show&artist=Queen");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await section(highlights, "Most played songs")
    .getByRole("listitem")
    .filter({ hasText: "Somebody To Love" })
    .filter({ hasNotText: "Live" })
    .getByRole("button")
    .click();
  const panel = page.getByRole("dialog", { name: "Episodes with Somebody To Love" });
  await expect(panel.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
});

test("a picked song's popovers list the episodes it shares", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show&song=Red%20Right%20Hand");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await section(highlights, "Aired alongside")
    .getByRole("listitem")
    .filter({ hasText: "Queen" })
    .filter({ hasNotText: "Live" })
    .getByRole("button", { name: "in 2 episodes" })
    .click();
  const both = page.getByRole("dialog", { name: "Episodes with both it and Red Right Hand" });
  await expect(both.getByRole("listitem")).toHaveText(["Feb 13, 2026", "Nov 7, 2025"]);
});

test("stats keep only the picked genres, counting artists from those songs", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(highlights.getByRole("link", { name: "Кукавица" }).first()).toBeVisible();
  await page.getByText("Any genre", { exact: true }).filter({ visible: true }).click();
  await page.getByRole("checkbox", { name: "Rock", exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show&genre=Rock$/);
  await expect(
    page.getByRole("group").getByText("Rock", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(highlights.getByRole("link", { name: "Кукавица" })).toHaveCount(0);
  await expect(highlights.getByRole("link", { name: /^Somebody To Love/ }).first()).toBeVisible();
});

test("a filter's clear button is easy to tap without moving its label", async ({ page }) => {
  await page.goto("/stats?show=sample-show&from=2026-01-10");
  const top = async (name: string) =>
    (await page.getByLabel(name, { exact: true }).boundingBox())?.y;
  expect(await top("From")).toBe(await top("To"));
  const box = await page
    .getByRole("link", { name: "Clear the start date", exact: true })
    .boundingBox();
  if (!box) throw new Error("no clear button");
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const hit = (dx: number, dy: number) =>
    page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("aria-label"),
      [centre.x + dx, centre.y + dy] as const,
    );
  for (const [dx, dy] of [
    [-11.5, 0],
    [11.5, 0],
    [0, -11.5],
    [0, 11.5],
  ] as const) {
    expect(await hit(dx, dy)).toBe("Clear the start date");
  }
});

test("each filter clears on its own, and offers to only while set", async ({ page }) => {
  await page.goto("/stats?show=sample-show&from=2026-01-10&genre=Rock&rfrom=1970");
  const clear = (name: string) => page.getByRole("link", { name, exact: true });
  await expect(clear("Clear the end date")).toHaveCount(0);
  await expect(clear("Count every episode")).toHaveCount(0);

  await clear("Clear the start date").click();
  await expect(page).toHaveURL(/\?show=sample-show&genre=Rock&rfrom=1970$/);
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("");
  await expect(clear("Clear the start date")).toHaveCount(0);

  await clear("Clear genres").click();
  await expect(page).toHaveURL(/\?show=sample-show&rfrom=1970$/);

  await clear("Clear release years").click();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(page.getByLabel("Released from")).toHaveValue("");
  await expect(page.getByText("Counted from 5 analysed episodes")).toBeVisible();
});

test("a picked artist that didn't air empties most played, and its field says so", async ({
  page,
}) => {
  await page.goto("/stats?show=sample-show&artist=nobody");
  await expect(page.getByText("Nothing called “nobody” aired in these episodes.")).toBeVisible();
  await expect(section(page, "Most played songs").getByRole("link")).toHaveCount(0);
  await expect(section(page, "Most played artists").getByRole("link")).toHaveCount(0);
});

test("an artist the country filter leaves out isn't called missing", async ({ page }) => {
  await page.goto("/stats?show=sample-show&artist=khruangbin&country=GB");
  await expect(page.getByText(/^Nothing called/)).toHaveCount(0);
  await expect(page.getByLabel("Artist", { exact: true })).toHaveValue("Khruangbin");
  await expect(section(page, "Most played songs").getByRole("link")).toHaveCount(0);
});

test("Clear both leaves focus in the artist field", async ({ page }) => {
  await page.goto("/stats?show=sample-show&artist=queen&song=somebody+to+love");
  await page.getByRole("button", { name: "Clear both" }).click();
  await expect(page).toHaveURL(/\/stats\?show=sample-show$/);
  await expect(page.getByLabel("Artist", { exact: true })).toBeFocused();
});

test("a picked artist the genre filter leaves out isn't called missing", async ({ page }) => {
  await page.goto("/stats?show=sample-show&artist=queen&genre=Jazz");
  await expect(page.getByLabel("Artist", { exact: true })).toHaveValue("Queen");
  await expect(page.getByText(/^Nothing called/)).toHaveCount(0);
  await expect(section(page, "Most played songs").getByRole("link")).toHaveCount(0);
});
