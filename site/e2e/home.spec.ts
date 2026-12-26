import { expect, test } from "./test";

test("the home page lists the latest episodes and leads to Radio, Live, Radio show stats and search, with no concert data", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Sample Show" }).first()).toBeVisible();
  const newest = main.getByRole("button", { name: "What’s under Feb 13, 2026" });
  await newest.click();
  await expect(newest).toHaveAttribute("aria-expanded", "true");
  await expect(main.getByText("Red Right Hand")).toBeVisible();

  await main.getByRole("link", { name: /^Radio shows/ }).click();
  await expect(page).toHaveURL(/\/shows$/);
  await expect(page.getByRole("heading", { level: 1, name: "Radio" })).toBeVisible();
  await page.goBack();
  await main.getByRole("link", { name: /^Live/ }).click();
  await expect(page).toHaveURL(/\/live$/);
  await page.goBack();
  await main.getByRole("link", { name: /^Radio show stats/ }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await page.goBack();
  const box = main.getByRole("searchbox", { name: "Find an artist or song" });
  await box.fill("balasevic");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=balasevic$/);

  const html = await (await request.get("/")).text();
  expect(html).not.toContain('<meta name="robots"');
  expect(html).not.toContain("The Sample Band");
  expect(html).not.toContain("Sample Hall");
});
