import { useState } from "react";
import { signInHere } from "@/account/use-signed-in";

export function useSignInPrompt() {
  const [busy, setBusy] = useState(false);
  return {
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
  };
}
