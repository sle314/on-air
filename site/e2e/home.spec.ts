import { section } from "./sections";
import { expect, test } from "./test";

test("the home page leads with the newest concerts and bands, then the radio, and leads to each part and search", async ({
  page,
}) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /^Concerts/ })).toBeVisible();
  await expect(page.getByRole("definition").first()).toHaveText("4");
  await expect(
    section(page, "Latest concerts").getByRole("link", { name: "The Sample Band" }).first(),
  ).toBeVisible();
  await expect(section(page, "Bands playing lately").getByRole("link")).toHaveText([
    "All bands",
    "Nick Cave & The Bad Seeds",
    "The Sample Band",
  ]);
  await expect(
    section(page, "Most aired on the radio").getByRole("link", { name: "Red Right Hand" }),
  ).toBeVisible();
  const episodes = section(page, "Latest episodes");
  const newest = episodes.getByRole("button", { name: "What’s under Feb 13, 2026" });
  await newest.click();
  await expect(newest).toHaveAttribute("aria-expanded", "true");

  await main.getByRole("link", { name: /^Concerts/ }).click();
  await expect(page).toHaveURL(/\/live$/);
  await page.goBack();
  await main.getByRole("link", { name: /^Radio shows/ }).click();
  await expect(page).toHaveURL(/\/shows$/);
  await page.goBack();
  await main.getByRole("link", { name: /^Radio show stats/ }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await page.goBack();
  const box = main.getByRole("searchbox", { name: "Find an artist or song" });
  await box.fill("balasevic");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=balasevic$/);
});
