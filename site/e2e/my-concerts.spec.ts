import type { Page } from "@playwright/test";
import { clickAndSave, isServerAction } from "./saves";
import { hydrated } from "./sections";
import { signInAs } from "./sign-in";
import { expect, test } from "./test";

const BAND = "/artists/the-sample-band";
const CONCERTS = `${BAND}/concerts`;

async function openConcert(page: Page) {
  await page.goto(CONCERTS);
  await page.getByRole("link", { name: "Apr 12, 2025" }).click();
  await expect(page).toHaveURL(/\/live\/\d+-2025-04-12-sampletown$/);
}

test("a visitor not signed in is offered sign-in, on the header and the concert", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (isServerAction(request) || new URL(request.url()).pathname.startsWith("/api/auth")) {
      asked.push(request.url());
    }
  });
  await openConcert(page);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in to mark that you were there" }),
  ).toBeVisible();
  await page.goto("/me");
  await expect(page.getByText("Sign in to see the concerts you marked.")).toBeVisible();
  expect(asked).toEqual([]);
});

test("a signed-in visitor marks a concert, sees it on Mine, and unmarks it", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await openConcert(page);
  const mark = page.getByRole("button", { name: "I was there", exact: true });
  await expect(mark).toHaveAttribute("aria-pressed", "false");
  await clickAndSave(page, mark);
  await expect(mark).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: "Mine", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mine" })).toBeVisible();
  await expect(
    page.locator("main").getByRole("link", { name: /^\w{3} \d{1,2}, \d{4}/ }),
  ).toHaveText(["Apr 12, 2025 · The Sample Band"]);
  await page.getByRole("link", { name: "Highlights", exact: true }).click();
  await expect(page).toHaveURL(/\/me\/highlights$/);
  await expect(page.getByRole("link", { name: "My concerts", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("heading", { name: "The Sample Band", exact: true }).getByRole("link"),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Heard most" })).toContainText("Sample Closer");
  const albums = page.getByRole("region", { name: "Of their albums" });
  await expect(albums).toContainText("Sample Debut");
  await expect(albums).toContainText("2 of 4");
  await page.getByRole("link", { name: "Your concert of The Sample Band" }).click();
  await expect(page).toHaveURL(/\/me\?band=\d+$/);
  await expect(page.getByRole("link", { name: "List", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await openConcert(page);
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await clickAndSave(page, mark);
  await expect(mark).toHaveAttribute("aria-pressed", "false");
  await page.goto("/me");
  await expect(page.getByText("You haven't marked a concert yet.", { exact: false })).toBeVisible();
});

test("a concert says so when the visitor's marks can't be loaded, and still marks", async ({
  page,
  context,
}) => {
  await signInAs(context);
  let refuse = true;
  await page.route("**/*", (route) =>
    refuse && isServerAction(route.request()) ? route.abort() : route.fallback(),
  );
  await openConcert(page);
  // The page's favorite star fails to load as well, with its own alert.
  const marksAlert = page
    .locator("main")
    .getByRole("alert")
    .filter({ hasText: "Something went wrong. Try again." });
  await expect(marksAlert).toBeVisible();
  const mark = page.getByRole("button", { name: "I was there", exact: true });
  await expect(mark).toBeEnabled();
  refuse = false;
  await clickAndSave(page, mark);
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await expect(marksAlert).toHaveCount(0);
});

test("a visitor unmarks a concert from My concerts, the page redrawing without it", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await openConcert(page);
  await clickAndSave(page, page.getByRole("button", { name: "I was there", exact: true }));
  await page.goto("/me");
  const unmark = page.getByRole("button", {
    name: "Unmark: The Sample Band, Apr 12, 2025, Sample Hall, Sampletown, Croatia",
  });
  await clickAndSave(page, unmark);
  await expect(page.getByText("You haven't marked a concert yet.")).toBeVisible();
  await expect(unmark).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Mine" })).toBeFocused();
  await page.getByRole("link", { name: "Add concerts you went to" }).click();
  await expect(page).toHaveURL(/\/live$/);
});

test("My concerts lists every marked concert, filtered to one band on asking", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.goto("/live?setlist=all");
  for (const concert of [
    "The Sample Band, Apr 11, 2025, Sample Hall, Sampletown, Croatia",
    "Nick Cave & The Bad Seeds, Oct 1, 2025, Sample Hall, Sampletown, Croatia",
  ]) {
    await clickAndSave(page, page.getByRole("button", { name: `I was there: ${concert}` }));
  }
  await page.goto("/me");
  const concerts = page.locator("main").getByRole("link", { name: /^\w{3} \d{1,2}, \d{4}/ });
  await expect(concerts).toHaveText([
    "Oct 1, 2025 · Nick Cave & The Bad Seeds",
    "Apr 11, 2025 · The Sample Band",
  ]);
  await expect(page.getByRole("checkbox", { name: "Only concerts I went to" })).toHaveCount(0);
  const picker = page.getByLabel("Band", { exact: true });
  await hydrated(picker);
  await picker.selectOption({ label: "The Sample Band (1)" });
  await expect(page).toHaveURL(/\/me\?band=\d+$/);
  await expect(concerts).toHaveText(["Apr 11, 2025 · The Sample Band"]);
});

test("My concerts' highlights keep to one marked band at a time, picked from those marked", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.goto("/live?setlist=all");
  for (const concert of [
    "The Sample Band, Apr 12, 2025, Sample Hall, Sampletown, Croatia",
    "The Sample Band, Apr 11, 2025, Sample Hall, Sampletown, Croatia",
    "Nick Cave & The Bad Seeds, Oct 1, 2025, Sample Hall, Sampletown, Croatia",
  ]) {
    await clickAndSave(page, page.getByRole("button", { name: `I was there: ${concert}` }));
  }

  await page.goto("/me/highlights");
  const picker = page.getByLabel("Band", { exact: true });
  await hydrated(picker);
  await expect(picker.getByRole("option")).toHaveText([
    "The Sample Band (2)",
    "Nick Cave & The Bad Seeds (1)",
  ]);
  const yours = page.getByRole("link", { name: /^(Your concert|All \d+ of your concerts) of / });
  await expect(yours).toHaveText("All 2 of your concerts of The Sample Band");
  await expect(page.getByRole("region", { name: "Heard most" })).toContainText("Sample Closer");

  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/me/highlights?**", async (route) => {
    const request = route.request();
    if (request.method() === "GET" && request.headers().rsc === "1") await held;
    await route.continue();
  });
  const results = page.locator("[aria-busy]", { has: yours });
  const nickCave =
    (await picker.locator("option", { hasText: "Nick Cave" }).getAttribute("value")) ?? "";
  await picker.selectOption({ label: "Nick Cave & The Bad Seeds (1)" });
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(picker).toHaveValue(nickCave);
  await expect(page).toHaveURL(/\/me\/highlights$/);
  release();
  await expect(page).toHaveURL(new RegExp(`/me/highlights\\?band=${nickCave}$`));
  await page.unroute("**/me/highlights?**");
  await expect(yours).toHaveText("Your concert of Nick Cave & The Bad Seeds");
  await expect(page.getByRole("region", { name: "Heard most" })).toContainText("Red Right Hand");
  await expect(page.getByRole("region", { name: "Heard most" })).not.toContainText("Sample Closer");

  await page.goBack();
  await expect(yours).toHaveText("All 2 of your concerts of The Sample Band");
  await page.goto("/me/highlights?band=abc");
  await expect(yours).toHaveText("All 2 of your concerts of The Sample Band");

  await page.goto("/me/highlights");
  await hydrated(picker);
  await picker.selectOption({ label: "Nick Cave & The Bad Seeds (1)" });
  await expect(yours).toHaveText("Your concert of Nick Cave & The Bad Seeds");
  await page.getByRole("link", { name: "List", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/me\\?band=${nickCave}$`));
  await clickAndSave(
    page,
    page.getByRole("button", {
      name: "Unmark: Nick Cave & The Bad Seeds, Oct 1, 2025, Sample Hall, Sampletown, Croatia",
    }),
  );
  await page.getByRole("link", { name: "Highlights", exact: true }).click();
  await expect(yours).toHaveText("All 2 of your concerts of The Sample Band");
  // The list's own picker stays, hidden, in the page Next keeps from before.
  await expect(picker).toBeHidden();
});

test("a band whose marked concerts have no known setlist says so", async ({ page, context }) => {
  await signInAs(context);
  await page.goto("/live?setlist=all");
  await clickAndSave(
    page,
    page.getByRole("button", {
      name: "I was there: The Sample Band, Apr 11, 2025, Sample Hall, Sampletown, Croatia",
    }),
  );
  await page.goto("/me/highlights");
  await expect(
    page.getByText("No setlist is known for your concerts of The Sample Band."),
  ).toBeVisible();
  await expect(page.getByText("Songs heard")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Heard most" })).toHaveCount(0);
});

test("signing out leaves a page that offers sign-in again", async ({ page, context }) => {
  await signInAs(context);
  await page.goto("/");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});

test("a visitor deletes their account, every mark going with it, and is signed out", async ({
  page,
  context,
}) => {
  const visitor = await signInAs(context);
  await openConcert(page);
  await clickAndSave(page, page.getByRole("button", { name: "I was there", exact: true }));
  await expect(page.getByRole("button", { name: "I was there", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goto("/me");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Keep it" }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await page.goto("/me");
  await expect(page.getByText("Sign in to see the concerts you marked.")).toBeVisible();
  await signInAs(context, visitor);
  await page.goto("/me");
  await expect(page.getByText("You haven't marked a concert yet.", { exact: false })).toBeVisible();
});

test("the privacy notice is a footer link away", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deleting it all" })).toBeVisible();
});

test("a signed-in visitor keeps Live and a band's concerts to those they went to", async ({
  page,
  context,
}) => {
  const wentOnly = page.getByRole("checkbox", { name: "Only concerts I went to" });
  const concerts = page.locator("main").getByRole("link", { name: /^\w{3} \d{1,2}, \d{4}/ });
  // Signed out, the filter is neither offered nor followed.
  await page.goto("/live?went=1");
  await expect(
    page.getByRole("checkbox", { name: "Show concerts with no known setlist" }),
  ).toBeVisible();
  await expect(wentOnly).toHaveCount(0);
  await expect(concerts).toHaveCount(3);

  await signInAs(context);
  await page.reload();
  await expect(page.getByText("Nothing matches these filters.")).toBeVisible();
  await expect(wentOnly).toBeChecked();
  await expect(page.getByLabel("From", { exact: true })).toBeVisible();
  await openConcert(page);
  await clickAndSave(page, page.getByRole("button", { name: "I was there", exact: true }));
  await page.goto("/live");
  await expect(concerts).toHaveCount(3);
  await (await hydrated(wentOnly)).check();
  await expect(page).toHaveURL(/\/live\?went=1$/);
  await expect(concerts).toHaveText(["Apr 12, 2025 · The Sample Band"]);

  await page.goto(`${CONCERTS}?went=1`);
  await expect(concerts).toHaveText(["Apr 12, 2025"]);
  await (await hydrated(wentOnly)).uncheck();
  await expect(page).toHaveURL(new RegExp(`${CONCERTS}$`));
  await expect(concerts).toHaveCount(2);
});
