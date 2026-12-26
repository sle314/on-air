import { useSyncExternalStore } from "react";
import { loadAuthClient } from "@/account/auth-client";
import { hasSignedInHint } from "@/account/signed-in-hint";

const noChanges = () => () => {};

/** Whether someone seems signed in, from the hint cookie; false while the page is rendered on
 * the server, so a prerendered page is the same for everyone. */
export function useSignedIn(): boolean {
  return useSyncExternalStore(
    noChanges,
    () => hasSignedInHint(document.cookie),
    () => false,
  );
}

/** Off to Google, and back to this page once signed in. Throws when it can't start, as the
 * client reports that rather than throwing. */
export async function signInHere(): Promise<void> {
  const back = window.location.pathname + window.location.search;
  const client = await loadAuthClient();
  const { error } = await client.signIn.social({ provider: "google", callbackURL: back });
  if (error) throw new Error(error.message ?? "sign_in_failed");
}
