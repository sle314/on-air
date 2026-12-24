/** A cookie the page's own script can read, set beside the real session: it only decides
 * whether to show "Sign in" or the account links, so a signed-out visit asks the server
 * nothing. Everything that reads or writes marks checks the real session. */
export const SIGNED_IN_HINT = "on-air-signed-in";

export function hasSignedInHint(cookies: string): boolean {
  return cookies.split(";").some((cookie) => cookie.trim().startsWith(`${SIGNED_IN_HINT}=`));
}
