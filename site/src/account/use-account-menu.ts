import { useState, useSyncExternalStore } from "react";
import { authClient } from "@/account/auth-client";
import { hasSignedInHint } from "@/account/signed-in-hint";

const noChanges = () => () => {};

export function useAccountMenu() {
  const signedIn = useSyncExternalStore(
    noChanges,
    () => hasSignedInHint(document.cookie),
    () => false,
  );
  const [busy, setBusy] = useState(false);
  return {
    signedIn,
    busy,
    signIn: async () => {
      setBusy(true);
      const back = window.location.pathname + window.location.search;
      await authClient.signIn.social({ provider: "google", callbackURL: back });
    },
    signOut: async () => {
      setBusy(true);
      await authClient.signOut();
      // Pages already shown may hold the signed-in view; start this one afresh.
      window.location.reload();
    },
  };
}
