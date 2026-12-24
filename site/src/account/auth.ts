import "server-only";
import { type Auth, createAuth } from "@/account/create-auth";
import { signInSettings } from "@/account/sign-in-settings";

let site: Auth | null | undefined;

/** The site's sign-in, or null when it isn't configured. */
export function siteAuth(): Auth | null {
  if (site === undefined) {
    const settings = signInSettings();
    site = settings ? createAuth(settings) : null;
  }
  return site;
}
