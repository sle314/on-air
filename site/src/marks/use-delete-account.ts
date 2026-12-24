import { useState } from "react";
import { deleteMyAccount } from "@/marks/actions";

export function useDeleteAccount() {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return {
    asking,
    busy,
    failed,
    ask: () => setAsking(true),
    keep: () => setAsking(false),
    confirm: async () => {
      setBusy(true);
      setFailed(false);
      try {
        if ((await deleteMyAccount()) !== "deleted") throw new Error("session_gone");
        // A fresh page, signed out: nothing shown already may still hold the marks or favorites.
        window.location.assign("/");
      } catch {
        setBusy(false);
        setFailed(true);
      }
    },
  };
}
