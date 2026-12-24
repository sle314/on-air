import "server-only";
import { currentPerson } from "@/account/session";
import { signInSettings } from "@/account/sign-in-settings";
import { marksDatabase } from "@/marks/marks-database";

/** The session's visitor and the connection that writes their marks and favorites; null when
 * sign-in is off or no one is signed in. The visitor is always the session's, never anything
 * a page sends. */
export async function signedInVisitor() {
  const settings = signInSettings();
  const person = settings && (await currentPerson());
  return settings && person ? { person, db: marksDatabase(settings.marksUrl) } : null;
}
