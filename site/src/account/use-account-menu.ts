import { useState } from "react";
import { loadAuthClient } from "@/account/auth-client";
import { signInHere, useSignedIn } from "@/account/use-signed-in";

export function useAccountMenu() {
  const signedIn = useSignedIn();
  const [busy, setBusy] = useState(false);
  return {
    signedIn,
    busy,
    signIn: async () => {
      setBusy(true);
      try {
        await signInHere();
      } catch (error) {
        setBusy(false);
        console.warn("sign_in_failed", { message: String(error) });
      }
    },
    signOut: async () => {
      setBusy(true);
      await (await loadAuthClient()).signOut();
      // Pages already shown may hold the signed-in view; start this one afresh.
      window.location.reload();
    },
  };
}
