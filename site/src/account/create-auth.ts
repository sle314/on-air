import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import type { GoogleOptions } from "better-auth/social-providers";
import { personOf } from "@/account/person";
import type { SignInSettings } from "@/account/sign-in-settings";
import { SIGNED_IN_HINT } from "@/account/signed-in-hint";

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const BASE_PATH = "/api/auth";
/** All a Google sign-in needs. The rest (updating or deleting the user, accounts, other
 * sessions) is left out, chiefly so no visitor can set their own `person`. */
const SERVED = new Set(["/sign-in/social", "/get-session", "/sign-out", "/ok", "/error"]);
const CALLBACK = "/callback/";

/** Sign-in with Google and no database: the session is an encrypted cookie, and the only
 * thing kept of the visitor is `person`, worked out from their Google id. */
export function createAuth(settings: SignInSettings, google: Partial<GoogleOptions> = {}) {
  return betterAuth({
    secret: settings.secret,
    basePath: BASE_PATH,
    baseURL: settings.baseURL,
    session: { expiresIn: SESSION_SECONDS },
    // Google's tokens aren't needed once the visitor is known.
    account: { storeAccountCookie: false },
    // Settable from the Google profile only: `answer` serves no endpoint that takes user fields.
    user: { additionalFields: { person: { type: "string", required: true } } },
    socialProviders: {
      google: {
        clientId: settings.googleId,
        clientSecret: settings.googleSecret,
        mapProfileToUser: (profile) => {
          const person = personOf(profile.sub, settings.personKey);
          // Better Auth needs an email; this one keeps the real one out of the cookie too.
          return { person, email: `${person}@person.invalid`, name: "", image: undefined };
        },
        ...google,
      },
    },
    // Better Auth puts the visitor's IP address and browser in the session, so in the cookie.
    databaseHooks: {
      session: {
        create: {
          before: async (session) => ({ data: { ...session, ipAddress: "", userAgent: "" } }),
        },
      },
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        const secure = ctx.context.authCookies.sessionToken.attributes.secure;
        const hint = { path: "/", sameSite: "lax", secure } as const;
        if (ctx.path === "/sign-out") ctx.setCookie(SIGNED_IN_HINT, "", { ...hint, maxAge: 0 });
        else if (ctx.context.newSession) {
          ctx.setCookie(SIGNED_IN_HINT, "1", { ...hint, maxAge: SESSION_SECONDS });
          // With no database Better Auth keeps users, accounts (Google's ID token, with the
          // email) and sessions in memory for good; the cookie is all a session needs.
          await ctx.context.internalAdapter.deleteUser(ctx.context.newSession.user.id);
        }
      }),
    },
    // Last, so sign-in from a server action can set its cookies.
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Answers a request to the sign-in routes, or 404 for one sign-in doesn't need. */
export function answer(auth: Auth, request: Request): Promise<Response> | Response {
  const path = new URL(request.url).pathname.slice(BASE_PATH.length);
  if (!SERVED.has(path) && !path.startsWith(CALLBACK)) {
    return new Response(null, { status: 404 });
  }
  return auth.handler(request);
}
