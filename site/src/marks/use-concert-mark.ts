import { useState } from "react";
import { signInHere } from "@/account/use-signed-in";
import { markHint } from "@/marks/mark-button.helpers";
import { markedConcerts } from "@/marks/marked-concerts";
import type { MarkOutcome } from "@/marks/marked-store";
import { markError } from "@/marks/row-concert-mark.helpers";
import { useMarkToggle } from "@/marks/use-mark-toggle";

// The concert page's button tells only that a change failed: signed out, it offers sign-in.
const failedOnly = (outcome: MarkOutcome) => markError(outcome) === "failed" || null;

export function useConcertMark(eventId: number) {
  const { state, phase, error, toggle } = useMarkToggle(markedConcerts, eventId, failedOnly);
  const [signInFailed, setSignInFailed] = useState(false);
  // A failed load is told until the visitor tries again; marking repeats safely.
  const [tried, setTried] = useState(false);

  return {
    signedOut: phase === "signed-out",
    marked: state === "marked",
    hint: markHint(state === "marked"),
    checking: state === "checking",
    // Signed out, a failed toggle is moot: the button offers sign-in instead.
    failed:
      signInFailed || (error === true && phase !== "signed-out") || (phase === "failed" && !tried),
    signIn: async () => {
      setSignInFailed(false);
      await signInHere().catch(() => setSignInFailed(true));
    },
    toggle: async () => {
      setTried(true);
      setSignInFailed(false);
      await toggle();
    },
  };
}
