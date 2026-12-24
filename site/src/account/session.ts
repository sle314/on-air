import "server-only";
import { headers } from "next/headers";
import { siteAuth } from "@/account/auth";

/** The signed-in visitor's `person`, from the session cookie alone; null when signed out. */
export async function currentPerson(): Promise<string | null> {
  const auth = siteAuth();
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.person ?? null;
}
