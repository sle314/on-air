import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { createAuth } from "../src/account/create-auth";
import { signInSettings } from "../src/account/sign-in-settings";

/** Signs the context in as the visitor with this Google id, a new one by default, with a
 * session cookie made the way the site makes one, from the same test keys
 * (`e2e/sign-in.env`); Google is never asked. Returns the id, to sign in again as them. */
export async function signInAs(
  context: BrowserContext,
  sub: string = randomUUID(),
): Promise<string> {
  const settings = signInSettings();
  if (!settings) throw new Error("load e2e/sign-in.env into the build's and the tests' env");
  const auth = createAuth(settings, { verifyIdToken: async () => true });
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { sub, email: `${sub}@example.test`, email_verified: true };
  const response = await auth.api.signInSocial({
    body: { provider: "google", idToken: { token: `${part({ alg: "RS256" })}.${part(claims)}.x` } },
    asResponse: true,
  });
  const url = settings.baseURL ?? "http://localhost:3100";
  await context.addCookies(
    response.headers.getSetCookie().map((cookie) => {
      const [pair = ""] = cookie.split(";");
      const at = pair.indexOf("=");
      return { name: pair.slice(0, at), value: pair.slice(at + 1), url };
    }),
  );
  return sub;
}
