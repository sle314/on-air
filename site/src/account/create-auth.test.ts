import { describe, expect, it } from "vitest";
import { answer, createAuth } from "@/account/create-auth";
import { personOf } from "@/account/person";
import { SIGNED_IN_HINT } from "@/account/signed-in-hint";

const SETTINGS = {
  secret: "a-test-secret-long-enough-for-better-auth-0123456789",
  googleId: "test-client",
  googleSecret: "test-client-secret",
  personKey: "test-person-key",
  marksUrl: "postgres://unused",
  baseURL: "http://localhost:3200",
};

/** An unsigned ID token as Google would send one; the test trusts it instead of Google. */
function idToken(sub: string): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { sub, email: `${sub}@example.test`, email_verified: true, name: "Someone" };
  return `${part({ alg: "RS256" })}.${part(claims)}.signature`;
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

async function signIn(auth: ReturnType<typeof createAuth>, sub: string): Promise<Response> {
  return auth.api.signInSocial({
    body: { provider: "google", idToken: { token: idToken(sub) } },
    headers: new Headers({ "user-agent": "Test Browser", "x-forwarded-for": "203.0.113.9" }),
    asResponse: true,
  });
}

describe("signing in with Google, with no database", () => {
  const auth = createAuth(SETTINGS, { verifyIdToken: async () => true });

  it("knows the visitor by their Google id alone, the same at every sign-in", async () => {
    const first = cookiesOf(await signIn(auth, "google-1"));
    const again = cookiesOf(
      await signIn(createAuth(SETTINGS, { verifyIdToken: async () => true }), "google-1"),
    );
    const other = cookiesOf(await signIn(auth, "google-2"));
    const person = async (cookie: string) =>
      (await auth.api.getSession({ headers: new Headers({ cookie }) }))?.user.person;
    expect(await person(first)).toBe(personOf("google-1", SETTINGS.personKey));
    expect(await person(again)).toBe(await person(first));
    expect(await person(other)).toBe(personOf("google-2", SETTINGS.personKey));
  });

  it("keeps nothing of a sign-in in the server's memory, the cookie still signing in", async () => {
    const fresh = createAuth(SETTINGS, { verifyIdToken: async () => true });
    const cookie = cookiesOf(await signIn(fresh, "google-6"));
    const context = await fresh.$context;
    for (const model of ["user", "account", "session"]) {
      expect(await context.adapter.count({ model })).toBe(0);
    }
    const session = await fresh.api.getSession({ headers: new Headers({ cookie }) });
    expect(session?.user.person).toBe(personOf("google-6", SETTINGS.personKey));
    expect([session?.session.ipAddress, session?.session.userAgent]).toEqual(["", ""]);
  });

  it("keeps no email, name or picture, and sets the hint the page reads", async () => {
    const response = await signIn(auth, "google-3");
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookiesOf(response) }),
    });
    expect(session?.user.email).not.toContain("google-3");
    expect(session?.user.name).toBe("");
    expect(session?.user.image ?? null).toBeNull();
    expect(response.headers.getSetCookie().some((c) => c.startsWith(`${SIGNED_IN_HINT}=1`))).toBe(
      true,
    );
  });

  it("has no session for a cookie it didn't make", async () => {
    const forged = createAuth(
      { ...SETTINGS, secret: "another-secret-long-enough-0123456789abcdef" },
      {
        verifyIdToken: async () => true,
      },
    );
    const cookie = cookiesOf(await signIn(forged, "google-1"));
    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
  });

  it("serves only the routes a Google sign-in needs, so no one can set their own person", async () => {
    const cookie = cookiesOf(await signIn(auth, "google-4"));
    const post = (path: string, body: object) =>
      answer(
        auth,
        new Request(`${SETTINGS.baseURL}/api/auth${path}`, {
          method: "POST",
          headers: { cookie, "content-type": "application/json", origin: SETTINGS.baseURL },
          body: JSON.stringify(body),
        }),
      );
    for (const path of ["/update-user", "/delete-user", "/list-accounts", "/sign-up/email"]) {
      expect((await post(path, { person: "someone-else" })).status).toBe(404);
    }
    const session = await answer(
      auth,
      new Request(`${SETTINGS.baseURL}/api/auth/get-session`, { headers: { cookie } }),
    );
    expect((await session.json()).user.person).toBe(personOf("google-4", SETTINGS.personKey));
  });

  it("clears the hint on signing out", async () => {
    const cookie = cookiesOf(await signIn(auth, "google-5"));
    const response = await answer(
      auth,
      new Request(`${SETTINGS.baseURL}/api/auth/sign-out`, {
        method: "POST",
        headers: { cookie, origin: SETTINGS.baseURL },
      }),
    );
    expect(response.status).toBe(200);
    const hint = response.headers.getSetCookie().find((c) => c.startsWith(`${SIGNED_IN_HINT}=`));
    expect(hint).toMatch(/Max-Age=0/);
  });
});
