import { expect, type Locator, test } from "@playwright/test";

import { section } from "./sections";

/** Sets a field as picking from its list does: the whole value at once, in a plain input event. */
async function pickFromList(field: Locator, value: string) {
  await field.evaluate((input: HTMLInputElement, picked) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, picked);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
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

  await page.getByRole("link", { name: "Count every episode in the range" }).click();
  await expect(page.getByText("Counted from 3 analysed episodes")).toBeVisible();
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

  await page.locator("summary:visible", { hasText: "Only from Serbia" }).click();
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
  const glance = highlights.locator("div.rounded-lg", { hasText: "At a glance" });
  await expect(glance.getByText("Rank")).toBeVisible();
  await expect(glance.getByText("#1", { exact: true })).toBeVisible();
  const plays = glance.locator("dl > div", { has: page.getByText("Plays", { exact: true }) });
  await expect(plays.getByText("3", { exact: true })).toBeVisible();
  const before = highlights.locator("div.rounded-lg", { hasText: "Aired right before" });
  await expect(before.getByRole("link", { name: "Somebody To Love" })).toBeVisible();
  await expect(before.getByText("2 times")).toBeVisible();

  await page.getByRole("button", { name: "Clear song" }).click();
  await expect(page).not.toHaveURL(/song=/);
  await expect(song).toHaveValue("");
  await expect(
    highlights.getByRole("heading", { name: "Nick Cave & The Bad Seeds" }),
  ).toBeVisible();

  await artist.pressSequentially("Queen");
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/artist=Nick/);
  await artist.fill("");
  await pickFromList(artist, "Queen");
  await expect(page).toHaveURL(/artist=Queen$/);
  await expect(highlights.getByRole("heading", { name: "Queen" })).toBeVisible();
  const songs = highlights.locator("div.rounded-lg", { hasText: "Most played songs" });
  await expect(songs.getByRole("listitem")).toHaveCount(2);
  await expect(page.locator("#stats-song-options option")).toHaveCount(2);

  await pickFromList(song, "Somebody To Love (Live) – Queen");
  await expect(page).toHaveURL(/song=Somebody/);
  await expect(artist).toHaveValue("Queen");
  await page.getByRole("button", { name: "Clear artist" }).click();
  await expect(page).not.toHaveURL(/artist=/);
  await expect(song).toHaveValue("Somebody To Love (Live) – Queen");

  await artist.fill("Nobody");
  await artist.press("Enter");
  await expect(page.getByText("Nothing called “Nobody” aired in these episodes.")).toBeVisible();
  await page.getByRole("button", { name: "Clear both" }).click();
  await expect(page).not.toHaveURL(/artist=|song=/);
  await expect(artist).toHaveValue("");
  await expect(song).toHaveValue("");
  await expect(highlights.getByText("Played together")).toBeVisible();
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
  await highlights.locator("li").getByRole("link", { name: "Queen", exact: true }).first().click();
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

test("stats keep only the picked genres, counting artists from those songs", async ({ page }) => {
  await page.goto("/stats/highlights?show=sample-show");
  const highlights = page.getByRole("region", { name: "Highlights" });
  await expect(highlights.getByRole("link", { name: "Кукавица" }).first()).toBeVisible();
  await page.locator("summary:visible", { hasText: "Any genre" }).click();
  await page.getByRole("checkbox", { name: "Rock", exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/stats\/highlights\?show=sample-show&genre=Rock$/);
  await expect(page.locator("summary:visible", { hasText: "Rock" })).toBeVisible();
  await expect(highlights.getByRole("link", { name: "Кукавица" })).toHaveCount(0);
  await expect(highlights.getByRole("link", { name: /^Somebody To Love/ }).first()).toBeVisible();
});
