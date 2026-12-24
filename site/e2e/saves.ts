import type { Locator, Page, Request } from "@playwright/test";
import { expect } from "./test";

export const isServerAction = (request: Request) =>
  request.method() === "POST" && request.headers()["next-action"] !== undefined;

/** Clicks and waits for the server to answer, as the button shows the change before it does. */
export async function clickAndSave(page: Page, button: Locator): Promise<void> {
  // Disabled while the visitor's marks or favorites load, which is a server action too.
  await expect(button).toBeEnabled();
  // Waits on the request the click sends, not on a load of the page's other store still out.
  const [save] = await Promise.all([page.waitForRequest(isServerAction), button.click()]);
  await save.response();
}
