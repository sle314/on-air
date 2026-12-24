import { signInAs } from "./sign-in";
import { expect, test } from "./test";

const BAND = "/artists/the-sample-band";

async function openConcert(page: import("@playwright/test").Page) {
  await page.goto(BAND);
  await page.getByRole("link", { name: "Apr 12, 2025" }).click();
  await expect(page).toHaveURL(/\/live\/\d+-2025-04-12-sampletown$/);
}

test("a visitor not signed in is offered sign-in, on the header and the concert", async ({
  page,
}) => {
  await openConcert(page);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in to mark that you were there" }),
  ).toBeVisible();
  await page.goto("/me");
  await expect(page.getByText("Sign in to see the concerts you marked.")).toBeVisible();
});

test("a signed-in visitor marks a concert, sees it on My concerts, and unmarks it", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await openConcert(page);
  const mark = page.getByRole("button", { name: "I was there" });
  await expect(mark).toHaveAttribute("aria-pressed", "false");
  await mark.click();
  await expect(mark).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: "My concerts" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My concerts" })).toBeVisible();
  const yours = page.getByRole("region", { name: "Your concerts" });
  await expect(yours.getByRole("link", { name: "The Sample Band" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Heard most" })).toContainText("Sample Closer");

  await openConcert(page);
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await mark.click();
  await expect(mark).toHaveAttribute("aria-pressed", "false");
  await page.goto("/me");
  await expect(page.getByText("You haven't marked a concert yet.", { exact: false })).toBeVisible();
});

test("signing out leaves a page that offers sign-in again", async ({ page, context }) => {
  await signInAs(context);
  await page.goto("/");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});
