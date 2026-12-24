export interface SignInSettings {
  secret: string;
  googleId: string;
  googleSecret: string;
  personKey: string;
  /** The login that writes visitors' concert marks. */
  marksUrl: string;
  /** The site's own address, for Google's callback; unset locally, where requests name it. */
  baseURL: string | undefined;
}

/** Sign-in is on only when every key is set, so local runs, tests and a deploy without them
 * show no sign-in at all. */
export function signInSettings(
  env: Record<string, string | undefined> = process.env,
): SignInSettings | null {
  const secret = env.BETTER_AUTH_SECRET;
  const googleId = env.GOOGLE_CLIENT_ID;
  const googleSecret = env.GOOGLE_CLIENT_SECRET;
  const personKey = env.PERSON_ID_SECRET;
  const marksUrl = env.MARKS_DATABASE_URL;
  if (!secret || !googleId || !googleSecret || !personKey || !marksUrl) return null;
  return { secret, googleId, googleSecret, personKey, marksUrl, baseURL: env.SITE_URL };
}

/** Whether visitors can sign in on this deploy. */
export const signInOn = (): boolean => signInSettings() !== null;
