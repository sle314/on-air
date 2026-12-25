import { useState, useSyncExternalStore } from "react";
import { signInHere } from "@/account/use-signed-in";
import { markHint } from "@/marks/mark-button.helpers";
import { markedConcerts } from "@/marks/marked-concerts";
import { hiddenOnServer, signedOutOnServer } from "@/marks/marked-store";
import { markError } from "@/marks/row-concert-mark.helpers";

export function useConcertMark(eventId: number) {
  const phase = useSyncExternalStore(
    markedConcerts.subscribe,
    markedConcerts.phase,
    signedOutOnServer,
  );
  const state = useSyncExternalStore(
    markedConcerts.subscribe,
    () => markedConcerts.stateOf(eventId),
    hiddenOnServer,
  );
  const [failed, setFailed] = useState(false);
  // A failed load is told until the visitor tries again; marking repeats safely.
  const [tried, setTried] = useState(false);

  return {
    signedOut: phase === "signed-out",
    marked: state === "marked",
    hint: markHint(state === "marked"),
    checking: state === "checking",
    failed: failed || (phase === "failed" && !tried),
    signIn: async () => {
      setFailed(false);
      await signInHere().catch(() => setFailed(true));
    },
    toggle: async () => {
      setTried(true);
      setFailed(false);
      const outcome = await markedConcerts.toggle(eventId);
      setFailed(markError(outcome) === "failed");
    },
  };
}
